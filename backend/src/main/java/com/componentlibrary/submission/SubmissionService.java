package com.componentlibrary.submission;

import com.componentlibrary.dto.request.SubmissionRequest;
import com.componentlibrary.dto.response.SubmissionCreatedResponse;
import com.componentlibrary.entity.Category;
import com.componentlibrary.entity.CodeBundle;
import com.componentlibrary.entity.Component;
import com.componentlibrary.entity.ComponentCode;
import com.componentlibrary.entity.ComponentStatus;
import com.componentlibrary.entity.ComponentSubmission;
import com.componentlibrary.entity.SubmissionCode;
import com.componentlibrary.entity.SubmissionHistory;
import com.componentlibrary.entity.SubmissionStatus;
import com.componentlibrary.exception.DuplicateResourceException;
import com.componentlibrary.exception.ValidationFailedException;
import com.componentlibrary.importer.NormalizedComponent;
import com.componentlibrary.repository.CategoryRepository;
import com.componentlibrary.repository.ComponentRepository;
import com.componentlibrary.repository.ComponentSubmissionRepository;
import com.componentlibrary.repository.ComponentVersionRepository;
import com.componentlibrary.repository.SubmissionHistoryRepository;
import com.componentlibrary.security.TrackingTokenService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Duration;
import java.time.Instant;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

/**
 * Creates submissions. Validation and duplicate checks happen on the server; the stored submission is plain
 * data in its own tables and is invisible to the public catalog until a moderator publishes it.
 */
@Service
public class SubmissionService {

    private static final Logger audit = LoggerFactory.getLogger("devlayers.audit");
    private static final EnumSet<SubmissionStatus> BLOCKING = EnumSet.of(SubmissionStatus.PENDING,
            SubmissionStatus.UNDER_REVIEW, SubmissionStatus.APPROVED, SubmissionStatus.PUBLISHED);

    private final SubmissionValidator validator;
    private final CategoryRepository categories;
    private final ComponentRepository components;
    private final ComponentSubmissionRepository submissions;
    private final SubmissionHistoryRepository history;
    private final ComponentVersionRepository versions;
    private final TrackingTokenService tokens;
    private final TransactionTemplate transaction;
    private final TransactionTemplate readOnlyTransaction;
    private final Duration tokenLifetime;

    public SubmissionService(SubmissionValidator validator, CategoryRepository categories, ComponentRepository components,
                             ComponentSubmissionRepository submissions, SubmissionHistoryRepository history,
                             ComponentVersionRepository versions, TrackingTokenService tokens,
                             PlatformTransactionManager transactionManager,
                             @Value("${app.submissions.token-ttl-days:90}") long tokenTtlDays) {
        this.validator = validator;
        this.categories = categories;
        this.components = components;
        this.submissions = submissions;
        this.history = history;
        this.versions = versions;
        this.tokens = tokens;
        this.transaction = new TransactionTemplate(transactionManager);
        this.readOnlyTransaction = new TransactionTemplate(transactionManager);
        this.readOnlyTransaction.setReadOnly(true);
        this.tokenLifetime = Duration.ofDays(tokenTtlDays);
    }

    public SubmissionCreatedResponse create(SubmissionRequest request) {
        Map<String, Category> categoryByName = new HashMap<>();
        for (Category category : categories.findAll()) {
            categoryByName.put(category.getName().toLowerCase(Locale.ROOT), category);
        }
        SubmissionValidator.Validated validated = validator.validate(request, categoryByName);
        NormalizedComponent value = validated.value();
        String contentHash = CodeHasher.hash(value.html(), value.css(), value.javascript(), value.react());

        // read-only transaction: the update path reads the published component's (lazy) code rows
        readOnlyTransaction.executeWithoutResult(status -> checkDuplicates(validated, contentHash));

        String token = tokens.generate();
        Instant now = Instant.now();

        ComponentSubmission submission = new ComponentSubmission();
        submission.setPublicId(UUID.randomUUID().toString());
        submission.setName(value.name());
        submission.setSlug(value.slug());
        submission.setDescription(value.description());
        submission.setCategory(value.category());
        submission.setAuthorName(value.author());
        submission.setLicense(value.license());
        submission.setPreviewType(value.previewType());
        submission.setFrameworks(String.join(",", value.frameworks()));
        submission.setTrackingTokenHash(tokens.hash(token));
        submission.setTrackingExpiresAt(now.plus(tokenLifetime));
        submission.setUpdatesSlug(validated.updatesSlug());
        submission.setVersionBump(validated.versionBump());
        submission.setVersionDescription(validated.versionDescription());
        submission.setContentHash(contentHash);
        submission.setActiveSlug(value.slug()); // unique: only one open submission per slug, even under a race
        value.tags().forEach(submission::addTag);

        SubmissionCode vanilla = submission.addCode(CodeBundle.VANILLA);
        vanilla.setHtmlCode(value.html());
        vanilla.setCssCode(value.css());
        vanilla.setJavascriptCode(value.javascript());
        if (!value.react().isEmpty()) {
            submission.addCode(CodeBundle.REACT).setSourceCode(value.react());
        }

        try {
            transaction.executeWithoutResult(status -> {
                ComponentSubmission saved = submissions.save(submission);
                // DRAFT only ever exists in the contributor's browser: the first stored state is PENDING.
                history.save(new SubmissionHistory(saved, SubmissionStatus.DRAFT, SubmissionStatus.PENDING,
                        null, false, "contributor"));
            });
        } catch (DataIntegrityViolationException ex) {
            // Lost a race for the slug (or, absurdly, the token hash): never overwrite, report a conflict.
            throw new DuplicateResourceException("A submission with this slug is already waiting for review.");
        }
        audit.info("submission.created id={} slug={} update={}", submission.getPublicId(), submission.getSlug(),
                validated.isUpdate());
        return new SubmissionCreatedResponse(submission.getPublicId(), SubmissionStatus.PENDING.name(),
                submission.getSlug(), token, submission.getTrackingExpiresAt(), submission.getSubmittedAt());
    }

    private void checkDuplicates(SubmissionValidator.Validated validated, String contentHash) {
        NormalizedComponent value = validated.value();
        if (validated.isUpdate()) {
            Component target = components.findBySlugAndStatus(validated.updatesSlug(), ComponentStatus.PUBLISHED)
                    .orElseThrow(() -> new ValidationFailedException(
                            List.of("updatesSlug: there is no published component '" + validated.updatesSlug() + "'")));
            if (sameCode(target, value)) {
                throw new ValidationFailedException(List.of("The code is identical to the current version of '"
                        + target.getSlug() + "'. There is nothing to update."));
            }
        } else if (components.existsBySlug(value.slug())) {
            throw new DuplicateResourceException("A component with the slug '" + value.slug()
                    + "' already exists. If you want to change it, submit your work as an update to it.");
        }
        if (submissions.existsByActiveSlug(value.slug())) {
            throw new DuplicateResourceException("A submission with the slug '" + value.slug()
                    + "' is already waiting for review.");
        }
        if (submissions.existsByContentHashAndStatusIn(contentHash, BLOCKING)) {
            throw new DuplicateResourceException("Identical code has already been submitted.");
        }
        if (!validated.isUpdate() && versions.existsByContentHash(contentHash)) {
            throw new DuplicateResourceException("Identical code is already published in the catalog.");
        }
    }

    private static boolean sameCode(Component component, NormalizedComponent value) {
        String html = "";
        String css = "";
        String javascript = "";
        String react = "";
        for (ComponentCode code : component.getCodes()) {
            if (CodeBundle.VANILLA.equals(code.getFramework())) {
                html = code.getHtmlCode();
                css = code.getCssCode();
                javascript = code.getJavascriptCode();
            } else if (CodeBundle.REACT.equals(code.getFramework())) {
                react = code.getSourceCode();
            }
        }
        return CodeHasher.hash(html, css, javascript, react)
                .equals(CodeHasher.hash(value.html(), value.css(), value.javascript(), value.react()));
    }
}
