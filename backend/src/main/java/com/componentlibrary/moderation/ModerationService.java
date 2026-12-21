package com.componentlibrary.moderation;

import com.componentlibrary.dto.request.ReviewRequest;
import com.componentlibrary.dto.response.ModerationCounts;
import com.componentlibrary.dto.response.ModerationDetail;
import com.componentlibrary.dto.response.ModerationSummary;
import com.componentlibrary.dto.response.PageResponse;
import com.componentlibrary.dto.response.PaginationResponse;
import com.componentlibrary.dto.response.PublishResult;
import com.componentlibrary.entity.Category;
import com.componentlibrary.entity.ComponentSubmission;
import com.componentlibrary.entity.SubmissionHistory;
import com.componentlibrary.entity.SubmissionStatus;
import com.componentlibrary.exception.InvalidRequestException;
import com.componentlibrary.exception.ResourceNotFoundException;
import com.componentlibrary.exception.ValidationFailedException;
import com.componentlibrary.repository.ComponentRepository;
import com.componentlibrary.repository.ComponentSubmissionRepository;
import com.componentlibrary.repository.SubmissionHistoryRepository;
import com.componentlibrary.service.CacheInvalidator;
import com.componentlibrary.specification.SubmissionSpecifications;
import com.componentlibrary.submission.SubmissionMapper;
import com.componentlibrary.submission.SubmissionValidator;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Moderator actions. Every state change goes through ComponentSubmission.moveTo (illegal moves are rejected),
 * writes a history row and an audit log line, and runs in one transaction under a row lock.
 * Publishing lives in PublishingService; this class wraps it so a failed attempt is recorded and caches are
 * cleared only after a successful commit.
 */
@Service
public class ModerationService {

    private static final Logger audit = LoggerFactory.getLogger("devlayers.audit");
    private static final Pattern UUID_FORMAT =
            Pattern.compile("^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$");
    private static final Set<String> SORT_FIELDS = Set.of("submittedAt", "updatedAt", "name");
    public static final int MIN_REASON = 5;
    public static final int MAX_NOTE = 1000;

    private final ComponentSubmissionRepository submissions;
    private final SubmissionHistoryRepository history;
    private final ComponentRepository components;
    private final SubmissionValidator validator;
    private final SubmissionMapper mapper;
    private final PublishingService publishing;
    private final PublishFailureRecorder failures;
    private final CacheInvalidator caches;
    private final int defaultSize;
    private final int maxSize;

    public ModerationService(ComponentSubmissionRepository submissions, SubmissionHistoryRepository history,
                             ComponentRepository components, SubmissionValidator validator, SubmissionMapper mapper,
                             PublishingService publishing, PublishFailureRecorder failures, CacheInvalidator caches,
                             @Value("${app.moderation.default-page-size:20}") int defaultSize,
                             @Value("${app.moderation.max-page-size:50}") int maxSize) {
        this.submissions = submissions;
        this.history = history;
        this.components = components;
        this.validator = validator;
        this.mapper = mapper;
        this.publishing = publishing;
        this.failures = failures;
        this.caches = caches;
        this.defaultSize = defaultSize;
        this.maxSize = maxSize;
    }

    // ---------------------------------------------------------------- reads

    @Transactional(readOnly = true)
    public PageResponse<ModerationSummary> list(String status, String category, String search, String sort,
                                                String direction, Integer page, Integer size) {
        int pageNumber = page == null ? 0 : page;
        if (pageNumber < 0 || pageNumber > 1_000_000) {
            throw new InvalidRequestException("page must be between 0 and 1000000");
        }
        int pageSize = size == null ? defaultSize : size;
        if (pageSize < 1) {
            throw new InvalidRequestException("size must be at least 1");
        }
        pageSize = Math.min(pageSize, maxSize);

        Specification<ComponentSubmission> spec = Specification.where(null);
        if (status != null && !status.isBlank()) {
            spec = spec.and(SubmissionSpecifications.hasStatus(parseStatus(status)));
        }
        if (category != null && !category.isBlank()) {
            spec = spec.and(SubmissionSpecifications.inCategory(category.trim()));
        }
        String cleanSearch = search == null ? "" : search.trim().replaceAll("\\s+", " ");
        if (cleanSearch.length() > 100) {
            throw new InvalidRequestException("search must be at most 100 characters");
        }
        if (!cleanSearch.isEmpty()) {
            spec = spec.and(SubmissionSpecifications.matchesSearch(cleanSearch));
        }

        String sortField = sort == null || sort.isBlank() ? "submittedAt" : sort.trim();
        if (!SORT_FIELDS.contains(sortField)) {
            throw new InvalidRequestException("sort must be one of " + String.join(", ", new java.util.TreeSet<>(SORT_FIELDS)));
        }
        Sort.Direction dir;
        if (direction == null || direction.isBlank()) {
            dir = "name".equals(sortField) ? Sort.Direction.ASC : Sort.Direction.DESC;
        } else if ("asc".equalsIgnoreCase(direction)) {
            dir = Sort.Direction.ASC;
        } else if ("desc".equalsIgnoreCase(direction)) {
            dir = Sort.Direction.DESC;
        } else {
            throw new InvalidRequestException("direction must be asc or desc");
        }
        Sort order = Sort.by(dir, sortField).and(Sort.by(Sort.Direction.ASC, "id"));

        Page<ComponentSubmission> result = submissions.findAll(spec, PageRequest.of(pageNumber, pageSize, order));
        List<ModerationSummary> data = result.getContent().stream().map(mapper::toSummary).toList();
        return new PageResponse<>(data, new PaginationResponse(result.getNumber(), result.getNumber() + 1,
                result.getSize(), result.getTotalElements(), result.getTotalPages(), result.hasNext(), result.hasPrevious()));
    }

    @Transactional(readOnly = true)
    public ModerationCounts counts() {
        Map<String, Long> byStatus = new LinkedHashMap<>();
        for (SubmissionStatus status : SubmissionStatus.values()) {
            byStatus.put(status.name(), 0L);
        }
        long total = 0;
        for (ComponentSubmissionRepository.StatusCount row : submissions.countByStatus()) {
            byStatus.put(row.getName().name(), row.getTotal());
            total += row.getTotal();
        }
        return new ModerationCounts(byStatus, total);
    }

    @Transactional(readOnly = true)
    public ModerationDetail detail(String id) {
        ComponentSubmission s = find(id);
        List<String> problems = validator.check(mapper.toRequest(s), Map.of(
                s.getCategory().getName().toLowerCase(Locale.ROOT), s.getCategory())).errors();
        List<String> warnings = new ArrayList<>();
        if (s.getStatus().isOpen()) {
            if (s.getUpdatesSlug() == null && components.existsBySlug(s.getSlug())) {
                warnings.add("A public component with this slug now exists; publishing will fail.");
            }
            if (s.getUpdatesSlug() != null && components.findBySlug(s.getUpdatesSlug()).isEmpty()) {
                warnings.add("The component this submission wants to update no longer exists.");
            }
        }
        boolean visible = s.getStatus() == SubmissionStatus.PUBLISHED;
        return new ModerationDetail(s.getPublicId(), s.getName(), s.getSlug(), s.getDescription(),
                s.getCategory().getName(), s.getAuthorName(), s.getLicense(), s.getPreviewType(), mapper.frameworks(s),
                mapper.tags(s), s.getStatus().name(), s.getUpdatesSlug(), s.getVersionBump(), s.getVersionDescription(),
                s.getClaimedBy(), s.getSubmittedAt(), s.getUpdatedAt(), s.getReviewedAt(), s.getPublishedAt(),
                s.getRejectionReason(), visible, visible && s.getPublishedComponent() != null ? s.getPublishedComponent().getSlug() : null,
                problems, warnings, mapper.code(s),
                history.findBySubmission_IdOrderByIdAsc(s.getId()).stream().map(mapper::toModerationHistory).toList());
    }

    // ---------------------------------------------------------------- actions

    @Transactional
    public ModerationDetail claim(String id, ReviewRequest body, String actor) {
        ComponentSubmission s = lock(id);
        SubmissionStatus previous = s.getStatus();
        s.moveTo(SubmissionStatus.UNDER_REVIEW);
        s.setClaimedBy(actor.length() > 40 ? actor.substring(0, 40) : actor);
        record(s, previous, note(body), false, actor, "claim");
        return detail(id);
    }

    @Transactional
    public ModerationDetail approve(String id, ReviewRequest body, String actor) {
        ComponentSubmission s = lock(id);
        // Re-check the stored data: never approve something the validator would refuse today.
        List<String> problems = validator.check(mapper.toRequest(s), Map.of(
                s.getCategory().getName().toLowerCase(Locale.ROOT), s.getCategory())).errors();
        SubmissionStatus previous = s.getStatus();
        if (!previous.canMoveTo(SubmissionStatus.APPROVED)) {
            s.moveTo(SubmissionStatus.APPROVED); // throws the standard "cannot become" conflict
        }
        if (!problems.isEmpty()) {
            throw new ValidationFailedException(problems);
        }
        s.moveTo(SubmissionStatus.APPROVED);
        s.setReviewedAt(Instant.now());
        record(s, previous, note(body), false, actor, "approve");
        return detail(id);
    }

    @Transactional
    public ModerationDetail reject(String id, ReviewRequest body, String actor) {
        String reason = body == null || body.reason() == null ? "" : body.reason().trim();
        if (reason.length() < MIN_REASON) {
            throw new ValidationFailedException(List.of("reason: tell the contributor why (at least " + MIN_REASON + " characters)"));
        }
        if (reason.length() > MAX_NOTE) {
            throw new ValidationFailedException(List.of("reason: at most " + MAX_NOTE + " characters"));
        }
        if (hasControl(reason)) {
            throw new ValidationFailedException(List.of("reason: contains control characters"));
        }
        ComponentSubmission s = lock(id);
        SubmissionStatus previous = s.getStatus();
        s.moveTo(SubmissionStatus.REJECTED);
        s.setReviewedAt(Instant.now());
        s.setRejectionReason(reason);
        record(s, previous, reason, true, actor, "reject");
        return detail(id);
    }

    /**
     * Publishes an APPROVED submission. The database work is one transaction in PublishingService: on any
     * failure everything is rolled back and the submission stays APPROVED so it can be retried. The failure is
     * then noted in the history (separate transaction), and caches are cleared only after a successful commit.
     */
    public PublishResult publish(String id, ReviewRequest body, String actor) {
        PublishResult result;
        try {
            result = publishing.publish(id, note(body), actor);
        } catch (RuntimeException ex) {
            failures.record(id, ex, actor);
            throw ex;
        }
        caches.clearAll();
        return result;
    }

    // ---------------------------------------------------------------- helpers

    private ComponentSubmission find(String id) {
        if (id == null || !UUID_FORMAT.matcher(id).matches()) {
            throw new ResourceNotFoundException("Submission not found");
        }
        return submissions.findByPublicId(id).orElseThrow(() -> new ResourceNotFoundException("Submission not found"));
    }

    private ComponentSubmission lock(String id) {
        if (id == null || !UUID_FORMAT.matcher(id).matches()) {
            throw new ResourceNotFoundException("Submission not found");
        }
        return submissions.findByPublicIdForUpdate(id).orElseThrow(() -> new ResourceNotFoundException("Submission not found"));
    }

    private void record(ComponentSubmission s, SubmissionStatus previous, String feedback, boolean isPublic,
                        String actor, String action) {
        history.save(new SubmissionHistory(s, previous, s.getStatus(), feedback, isPublic, actor));
        audit.info("moderation.{} id={} slug={} from={} to={} by={}", action, s.getPublicId(), s.getSlug(), previous,
                s.getStatus(), actor);
    }

    private static String note(ReviewRequest body) {
        if (body == null || body.note() == null || body.note().isBlank()) {
            return null;
        }
        String note = body.note().trim();
        if (note.length() > MAX_NOTE) {
            throw new ValidationFailedException(List.of("note: at most " + MAX_NOTE + " characters"));
        }
        if (hasControl(note)) {
            throw new ValidationFailedException(List.of("note: contains control characters"));
        }
        return note;
    }

    private static boolean hasControl(String text) {
        return text.chars().anyMatch(c -> Character.isISOControl(c) && c != '\n' && c != '\r' && c != '\t');
    }

    private static SubmissionStatus parseStatus(String status) {
        try {
            return SubmissionStatus.valueOf(status.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw new InvalidRequestException("status must be one of DRAFT, PENDING, UNDER_REVIEW, APPROVED, REJECTED, PUBLISHED");
        }
    }
}
