package com.componentlibrary.submission;

import com.componentlibrary.account.AuditLogService;
import com.componentlibrary.dto.request.SubmissionRequest;
import com.componentlibrary.dto.response.SubmissionCreatedResponse;
import com.componentlibrary.dto.response.SubmissionPublicResponse;
import com.componentlibrary.dto.response.SubmissionStatusResponse;
import com.componentlibrary.entity.Category;
import com.componentlibrary.entity.CodeBundle;
import com.componentlibrary.entity.Component;
import com.componentlibrary.entity.ComponentCode;
import com.componentlibrary.entity.ComponentStatus;
import com.componentlibrary.entity.ComponentSubmission;
import com.componentlibrary.entity.SubmissionCode;
import com.componentlibrary.entity.SubmissionHistory;
import com.componentlibrary.entity.SubmissionStatus;
import com.componentlibrary.entity.User;
import com.componentlibrary.exception.DuplicateResourceException;
import com.componentlibrary.exception.ForbiddenException;
import com.componentlibrary.exception.GoneException;
import com.componentlibrary.exception.InvalidRequestException;
import com.componentlibrary.exception.InvalidStateTransitionException;
import com.componentlibrary.exception.ResourceNotFoundException;
import com.componentlibrary.exception.UnauthorizedException;
import com.componentlibrary.exception.ValidationFailedException;
import com.componentlibrary.importer.NormalizedComponent;
import com.componentlibrary.repository.CategoryRepository;
import com.componentlibrary.repository.ComponentRepository;
import com.componentlibrary.repository.ComponentSubmissionRepository;
import com.componentlibrary.repository.ComponentVersionRepository;
import com.componentlibrary.repository.SubmissionHistoryRepository;
import com.componentlibrary.repository.UserRepository;
import com.componentlibrary.security.AuthUser;
import com.componentlibrary.security.OpaqueTokens;
import com.componentlibrary.security.TrackingTokenService;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Instant;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

/**
 * What a signed-in contributor can do with their own submissions: create, edit (while PENDING or after changes
 * were requested), resubmit, and link a pre-accounts ("legacy") submission to their account.
 *
 * Every method needs an account with a VERIFIED email address. A submission always belongs to the account that
 * created it; every later action checks that the caller is that owner (a stranger gets the same 404 as for an id
 * that does not exist). Validation and duplicate checks happen here, on the server, and the stored submission is
 * plain data in its own tables, invisible to the public catalog until a moderator publishes it. Edits run under
 * the same row lock moderators use, so a contributor can never change a submission while it is being reviewed.
 */
@Service
public class SubmissionService {

    /** A slug or a piece of code held by one of these cannot be submitted again. */
    private static final EnumSet<SubmissionStatus> BLOCKING = EnumSet.of(SubmissionStatus.PENDING,
            SubmissionStatus.UNDER_REVIEW, SubmissionStatus.APPROVED, SubmissionStatus.CHANGES_REQUESTED,
            SubmissionStatus.PUBLISHED);

    private final SubmissionValidator validator;
    private final CategoryRepository categories;
    private final ComponentRepository components;
    private final ComponentSubmissionRepository submissions;
    private final SubmissionHistoryRepository history;
    private final ComponentVersionRepository versions;
    private final UserRepository users;
    private final TrackingTokenService tokens;
    private final AuditLogService auditLog;
    private final SubmissionMapper mapper;
    private final TransactionTemplate transaction;
    private final TransactionTemplate readOnlyTransaction;

    public SubmissionService(SubmissionValidator validator, CategoryRepository categories, ComponentRepository components,
                             ComponentSubmissionRepository submissions, SubmissionHistoryRepository history,
                             ComponentVersionRepository versions, UserRepository users, TrackingTokenService tokens,
                             AuditLogService auditLog, SubmissionMapper mapper,
                             PlatformTransactionManager transactionManager) {
        this.validator = validator;
        this.categories = categories;
        this.components = components;
        this.submissions = submissions;
        this.history = history;
        this.versions = versions;
        this.users = users;
        this.tokens = tokens;
        this.auditLog = auditLog;
        this.mapper = mapper;
        this.transaction = new TransactionTemplate(transactionManager);
        this.readOnlyTransaction = new TransactionTemplate(transactionManager);
        this.readOnlyTransaction.setReadOnly(true);
    }

    // ---------------------------------------------------------------- create

    public SubmissionCreatedResponse create(AuthUser caller, SubmissionRequest request) {
        requireVerified(caller);
        User account = users.findById(caller.id()).orElseThrow(() -> new UnauthorizedException("Sign in again."));

        // A blank author defaults to the account's full name. The author is only a display name: the verified
        // identity of the contributor is the owning account, which moderators see as "submitted by".
        SubmissionRequest effective = withAuthor(request, account.getFullName());
        SubmissionValidator.Validated validated = validator.validate(effective, enabledCategories());
        NormalizedComponent value = validated.value();
        String contentHash = CodeHasher.hash(value.html(), value.css(), value.javascript(), value.react());

        // read-only transaction: the update path reads the published component's (lazy) code rows
        readOnlyTransaction.executeWithoutResult(status -> checkDuplicates(validated, contentHash, null));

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
        // Owned submissions are not read with tracking tokens. The column is mandatory, so it holds the hash of a
        // random value nobody ever sees, with an expiry that has already passed.
        submission.setTrackingTokenHash(OpaqueTokens.sha256(OpaqueTokens.generate()));
        submission.setTrackingExpiresAt(Instant.now().minusSeconds(1));
        submission.setLegacyUnclaimed(false);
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
                submission.setOwner(users.getReferenceById(caller.id()));
                ComponentSubmission saved = submissions.save(submission);
                // DRAFT only ever exists in the contributor's browser: the first stored state is PENDING.
                history.save(new SubmissionHistory(saved, SubmissionStatus.DRAFT, SubmissionStatus.PENDING,
                        null, false, label(caller), caller.id()));
                auditLog.record(caller.id(), "SUBMISSION_CREATED", "SUBMISSION", saved.getPublicId(),
                        "slug=" + saved.getSlug() + (validated.isUpdate() ? " (update proposal)" : ""));
            });
        } catch (DataIntegrityViolationException ex) {
            // Lost a race for the slug: never overwrite, report a conflict.
            throw new DuplicateResourceException("A submission with this slug is already waiting for review.");
        }
        return new SubmissionCreatedResponse(submission.getPublicId(), SubmissionStatus.PENDING.name(),
                submission.getSlug(), submission.getSubmittedAt());
    }

    // ---------------------------------------------------------------- edit and resubmit

    /**
     * Replaces the content of the caller's own submission. Allowed only while it is PENDING (nobody has started
     * reviewing) or CHANGES_REQUESTED. The slug and the "updates" target cannot change.
     */
    public SubmissionPublicResponse update(AuthUser caller, String id, SubmissionRequest request) {
        requireVerified(caller);
        return transaction.execute(status -> {
            ComponentSubmission s = lockOwned(caller, id);
            if (!s.getStatus().contributorMayEdit()) {
                throw new InvalidStateTransitionException("This submission can no longer be edited: it is "
                        + describe(s.getStatus()) + ".");
            }
            SubmissionRequest effective = forEdit(request, s);
            SubmissionValidator.Validated validated = validator.validate(effective, enabledCategories());
            NormalizedComponent value = validated.value();
            String contentHash = CodeHasher.hash(value.html(), value.css(), value.javascript(), value.react());
            checkDuplicates(validated, contentHash, s.getId());

            s.setName(value.name());
            s.setDescription(value.description());
            s.setCategory(value.category());
            s.setAuthorName(value.author());
            s.setLicense(value.license());
            s.setPreviewType(value.previewType());
            s.setFrameworks(String.join(",", value.frameworks()));
            s.replaceTags(value.tags());
            s.applyCode(value.html(), value.css(), value.javascript(), value.react());
            s.setVersionBump(validated.versionBump());
            s.setVersionDescription(validated.versionDescription());
            s.setContentHash(contentHash);
            auditLog.record(caller.id(), "SUBMISSION_EDITED", "SUBMISSION", s.getPublicId(),
                    "status=" + s.getStatus());
            submissions.saveAndFlush(s); // so the response carries the new updatedAt
            return mapper.toPublic(s);
        });
    }

    /** CHANGES_REQUESTED -> PENDING: the contributor says the requested changes are made. */
    public SubmissionStatusResponse resubmit(AuthUser caller, String id) {
        requireVerified(caller);
        return transaction.execute(status -> {
            ComponentSubmission s = lockOwned(caller, id);
            if (s.getStatus() != SubmissionStatus.CHANGES_REQUESTED) {
                throw new InvalidStateTransitionException("Only a submission with requested changes can be resubmitted "
                        + "(this one is " + describe(s.getStatus()) + ").");
            }
            if (!s.getCategory().isEnabled()) {
                throw new ValidationFailedException(List.of(
                        "category: this category is no longer available. Edit the submission and choose another one."));
            }
            SubmissionStatus previous = s.getStatus();
            s.moveTo(SubmissionStatus.PENDING);
            s.clearClaim();                 // any moderator may pick it up again
            s.setRejectionReason(null);     // the feedback was answered
            s.setReviewedAt(null);
            history.save(new SubmissionHistory(s, previous, SubmissionStatus.PENDING, null, false, label(caller),
                    caller.id()));
            auditLog.record(caller.id(), "SUBMISSION_RESUBMITTED", "SUBMISSION", s.getPublicId(), null);
            submissions.saveAndFlush(s);
            return mapper.toStatus(s);
        });
    }

    // ---------------------------------------------------------------- legacy submissions

    /**
     * Links a submission made before accounts existed to the caller's account. Possession of its tracking token
     * is the proof of ownership; without it nothing is ever assigned. After the claim the token stops working.
     */
    public SubmissionStatusResponse claimLegacy(AuthUser caller, String id, String token) {
        requireVerified(caller);
        if (!TrackingTokenService.hasValidFormat(token)) {
            throw new InvalidRequestException("The tracking token of the submission is required (header X-Tracking-Token).");
        }
        return transaction.execute(status -> {
            ComponentSubmission s = SubmissionIds.isValid(id) ? submissions.findByPublicIdForUpdate(id).orElse(null) : null;
            if (s == null || !s.isLegacyUnclaimed() || s.getOwner() != null || !tokens.isEnabled()
                    || !tokens.matches(token, s.getTrackingTokenHash())) {
                throw new ResourceNotFoundException("Submission not found");
            }
            if (Instant.now().isAfter(s.getTrackingExpiresAt())) {
                throw new GoneException("This tracking token has expired.");
            }
            s.setOwner(users.getReferenceById(caller.id()));
            s.setLegacyUnclaimed(false);
            s.setTrackingExpiresAt(Instant.now().minusSeconds(1));
            auditLog.record(caller.id(), "SUBMISSION_LEGACY_CLAIMED", "SUBMISSION", s.getPublicId(),
                    "slug=" + s.getSlug());
            submissions.saveAndFlush(s);
            return mapper.toStatus(s);
        });
    }

    // ---------------------------------------------------------------- helpers

    private static void requireVerified(AuthUser caller) {
        if (caller == null) {
            throw new UnauthorizedException("Sign in to contribute.");
        }
        if (!caller.emailVerified()) {
            throw new ForbiddenException("Verify your email address before you contribute. "
                    + "Use the link in the verification email, or ask for a new one.");
        }
    }

    /** Loads the submission under the row lock; a stranger or an unknown id is the same 404. */
    private ComponentSubmission lockOwned(AuthUser caller, String id) {
        ComponentSubmission s = SubmissionIds.isValid(id) ? submissions.findByPublicIdForUpdate(id).orElse(null) : null;
        if (s == null || s.getOwner() == null || !s.getOwner().getId().equals(caller.id())) {
            throw new ResourceNotFoundException("Submission not found");
        }
        return s;
    }

    /** Only enabled categories can receive new or edited submissions. */
    private Map<String, Category> enabledCategories() {
        Map<String, Category> byName = new HashMap<>();
        for (Category category : categories.findAllByEnabledTrueOrderByNameAsc()) {
            byName.put(category.getName().toLowerCase(Locale.ROOT), category);
        }
        return byName;
    }

    private static SubmissionRequest withAuthor(SubmissionRequest r, String fallbackAuthor) {
        if (r == null) {
            return null;
        }
        String author = r.author() == null || r.author().isBlank() ? fallbackAuthor : r.author();
        return new SubmissionRequest(r.name(), r.slug(), r.description(), r.category(), r.frameworks(), r.tags(),
                author, r.license(), r.previewType(), r.code(), r.updatesSlug(), r.versionBump(), r.versionDescription());
    }

    /** The slug and the update target are fixed when the submission is created; everything else may change. */
    private static SubmissionRequest forEdit(SubmissionRequest r, ComponentSubmission stored) {
        if (r == null) {
            return null;
        }
        List<String> errors = new ArrayList<>();
        if (r.slug() != null && !r.slug().isBlank() && !r.slug().equals(stored.getSlug())) {
            errors.add("slug: cannot be changed after the submission was created");
        }
        String sentUpdates = r.updatesSlug() == null || r.updatesSlug().isBlank() ? null : r.updatesSlug();
        if (sentUpdates != null && !sentUpdates.equals(stored.getUpdatesSlug())) {
            errors.add("updatesSlug: cannot be changed after the submission was created");
        }
        if (!errors.isEmpty()) {
            throw new ValidationFailedException(errors);
        }
        boolean update = stored.getUpdatesSlug() != null;
        String author = r.author() == null || r.author().isBlank() ? stored.getAuthorName() : r.author();
        return new SubmissionRequest(r.name(), stored.getSlug(), r.description(), r.category(), r.frameworks(),
                r.tags(), author, r.license(), r.previewType(), r.code(), stored.getUpdatesSlug(),
                update ? r.versionBump() : null, update ? r.versionDescription() : null);
    }

    /** @param excludeId a submission to leave out of the "already submitted" checks (the one being edited) */
    private void checkDuplicates(SubmissionValidator.Validated validated, String contentHash, Long excludeId) {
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
        if (excludeId == null && submissions.existsByActiveSlug(value.slug())) {
            // (when editing, the submission itself holds its slug, and the slug cannot change)
            throw new DuplicateResourceException("A submission with the slug '" + value.slug()
                    + "' is already waiting for review.");
        }
        boolean sameHash = excludeId == null
                ? submissions.existsByContentHashAndStatusIn(contentHash, BLOCKING)
                : submissions.existsByContentHashAndStatusInAndIdNot(contentHash, BLOCKING, excludeId);
        if (sameHash) {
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

    /** The history column is 60 characters wide; a username is at most 30. */
    private static String label(AuthUser caller) {
        return "user:" + caller.username();
    }

    private static String describe(SubmissionStatus status) {
        return status.name().toLowerCase(Locale.ROOT).replace('_', ' ');
    }
}
