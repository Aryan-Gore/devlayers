package com.componentlibrary.account;

import com.componentlibrary.dto.response.AccountResponses;
import com.componentlibrary.dto.response.PageResponse;
import com.componentlibrary.dto.response.PaginationResponse;
import com.componentlibrary.entity.ComponentSubmission;
import com.componentlibrary.entity.SubmissionStatus;
import com.componentlibrary.exception.InvalidRequestException;
import com.componentlibrary.repository.ComponentSubmissionRepository;
import com.componentlibrary.repository.UserFavoriteRepository;
import com.componentlibrary.security.AuthUser;
import com.componentlibrary.specification.SubmissionSpecifications;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** What a signed-in user sees about their own contributions. Everything is filtered by the caller's own id. */
@Service
@Transactional(readOnly = true)
public class DashboardService {

    private static final int DEFAULT_SIZE = 10;
    private static final int MAX_SIZE = 50;

    private final ComponentSubmissionRepository submissions;
    private final UserFavoriteRepository favorites;

    public DashboardService(ComponentSubmissionRepository submissions, UserFavoriteRepository favorites) {
        this.submissions = submissions;
        this.favorites = favorites;
    }

    public AccountResponses.DashboardOverview overview(AuthUser user) {
        Map<String, Long> byStatus = new LinkedHashMap<>();
        for (SubmissionStatus status : SubmissionStatus.values()) {
            if (status != SubmissionStatus.DRAFT) {   // drafts live only in the browser
                byStatus.put(status.name(), 0L);
            }
        }
        long total = 0;
        for (ComponentSubmissionRepository.StatusCount row : submissions.countByStatusForOwner(user.id())) {
            byStatus.merge(row.getName().name(), row.getTotal(), Long::sum);
            total += row.getTotal();
        }
        long pending = byStatus.get("PENDING") + byStatus.get("UNDER_REVIEW") + byStatus.get("APPROVED")
                + byStatus.get("CHANGES_REQUESTED");
        return new AccountResponses.DashboardOverview(total, byStatus.get("PUBLISHED"), pending,
                byStatus.get("REJECTED"), byStatus.get("CHANGES_REQUESTED"), favorites.countPublished(user.id()), byStatus);
    }

    /** `status` is optional and may list several statuses separated by commas (PENDING,UNDER_REVIEW). */
    public PageResponse<AccountResponses.MySubmission> submissions(AuthUser user, String status, Integer page, Integer size) {
        int pageNumber = page == null ? 0 : page;
        if (pageNumber < 0 || pageNumber > 100_000) {
            throw new InvalidRequestException("page must be between 0 and 100000");
        }
        int pageSize = size == null ? DEFAULT_SIZE : size;
        if (pageSize < 1) {
            throw new InvalidRequestException("size must be at least 1");
        }
        pageSize = Math.min(pageSize, MAX_SIZE);

        Specification<ComponentSubmission> spec = SubmissionSpecifications.ownedBy(user.id());
        List<SubmissionStatus> wanted = SubmissionStatus.parseList(status);
        if (!wanted.isEmpty()) {
            spec = spec.and(SubmissionSpecifications.hasStatusIn(wanted));
        }
        Sort order = Sort.by(Sort.Direction.DESC, "updatedAt").and(Sort.by(Sort.Direction.DESC, "id"));
        Page<ComponentSubmission> result = submissions.findAll(spec, PageRequest.of(pageNumber, pageSize, order));
        List<AccountResponses.MySubmission> data = result.getContent().stream().map(DashboardService::row).toList();
        return new PageResponse<>(data, new PaginationResponse(result.getNumber(), result.getNumber() + 1,
                result.getSize(), result.getTotalElements(), result.getTotalPages(), result.hasNext(), result.hasPrevious()));
    }

    /** One submission as its owner sees it in a list: only feedback written for the contributor, never internal notes. */
    public static AccountResponses.MySubmission row(ComponentSubmission s) {
        SubmissionStatus status = s.getStatus();
        boolean hasFeedback = status == SubmissionStatus.REJECTED || status == SubmissionStatus.CHANGES_REQUESTED;
        String publishedSlug = status == SubmissionStatus.PUBLISHED && s.getPublishedComponent() != null
                ? s.getPublishedComponent().getSlug() : null;
        return new AccountResponses.MySubmission(s.getPublicId(), s.getName(), s.getSlug(), s.getCategory().getName(),
                status.name(), s.getUpdatesSlug() != null, s.isLegacyUnclaimed(),
                hasFeedback ? s.getRejectionReason() : null, status.contributorMayEdit(),
                status == SubmissionStatus.CHANGES_REQUESTED, s.getSubmittedAt(), s.getUpdatedAt(), s.getReviewedAt(),
                publishedSlug);
    }
}
