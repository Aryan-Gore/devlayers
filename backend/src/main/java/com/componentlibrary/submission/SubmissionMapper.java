package com.componentlibrary.submission;

import com.componentlibrary.dto.request.ImportCode;
import com.componentlibrary.dto.request.SubmissionRequest;
import com.componentlibrary.dto.response.CodeResponse;
import com.componentlibrary.dto.response.ModerationHistoryEntry;
import com.componentlibrary.dto.response.ModerationSummary;
import com.componentlibrary.dto.response.SubmissionHistoryResponse;
import com.componentlibrary.dto.response.SubmissionPublicResponse;
import com.componentlibrary.dto.response.SubmissionStatusResponse;
import com.componentlibrary.entity.CodeBundle;
import com.componentlibrary.entity.ComponentSubmission;
import com.componentlibrary.entity.SubmissionCode;
import com.componentlibrary.entity.SubmissionHistory;
import com.componentlibrary.entity.SubmissionStatus;
import com.componentlibrary.entity.SubmissionTag;
import com.componentlibrary.entity.User;
import org.springframework.stereotype.Component;

import java.util.Arrays;
import java.util.List;

/** Explicit entity-to-DTO mapping for submissions. Entities are never serialized directly. */
@Component
public class SubmissionMapper {

    public List<String> frameworks(ComponentSubmission submission) {
        return Arrays.stream(submission.getFrameworks().split(",")).filter(s -> !s.isBlank()).toList();
    }

    public List<String> tags(ComponentSubmission submission) {
        return submission.getTags().stream().map(SubmissionTag::getTag).toList();
    }

    public CodeResponse code(ComponentSubmission submission) {
        String html = "";
        String css = "";
        String javascript = "";
        String react = "";
        for (SubmissionCode code : submission.getCodes()) {
            if (CodeBundle.VANILLA.equals(code.getFramework())) {
                html = nullToEmpty(code.getHtmlCode());
                css = nullToEmpty(code.getCssCode());
                javascript = nullToEmpty(code.getJavascriptCode());
            } else if (CodeBundle.REACT.equals(code.getFramework())) {
                react = nullToEmpty(code.getSourceCode());
            }
        }
        return new CodeResponse(html, css, javascript, react);
    }

    /** Rebuilds the request the contributor sent, so the same validator can re-check it (moderation, publishing). */
    public SubmissionRequest toRequest(ComponentSubmission submission) {
        CodeResponse code = code(submission);
        return new SubmissionRequest(submission.getName(), submission.getSlug(), submission.getDescription(),
                submission.getCategory().getName(), frameworks(submission), tags(submission),
                submission.getAuthorName(), submission.getLicense(), submission.getPreviewType(),
                new ImportCode(code.html(), code.css(), code.javascript(), code.react()),
                submission.getUpdatesSlug(), submission.getVersionBump(), submission.getVersionDescription());
    }

    public SubmissionStatusResponse toStatus(ComponentSubmission s) {
        return new SubmissionStatusResponse(s.getPublicId(), s.getName(), s.getSlug(), s.getStatus().name(),
                s.getSubmittedAt(), s.getUpdatedAt(), s.getReviewedAt(), s.getPublishedAt(), rejectionReason(s),
                feedback(s), publishedSlug(s), canEdit(s), canResubmit(s), s.isLegacyUnclaimed(), legacyExpiry(s));
    }

    public SubmissionPublicResponse toPublic(ComponentSubmission s) {
        return new SubmissionPublicResponse(s.getPublicId(), s.getName(), s.getSlug(), s.getDescription(),
                s.getCategory().getName(), frameworks(s), tags(s), s.getAuthorName(), s.getLicense(),
                s.getPreviewType(), s.getUpdatesSlug(), s.getVersionBump(), s.getVersionDescription(),
                s.getStatus().name(), s.getSubmittedAt(), s.getUpdatedAt(), s.getReviewedAt(), s.getPublishedAt(),
                rejectionReason(s), feedback(s), publishedSlug(s), canEdit(s), canResubmit(s), s.isLegacyUnclaimed(),
                legacyExpiry(s), code(s));
    }

    /** @param viewerId the signed-in moderator, to flag the reviews they hold */
    public ModerationSummary toSummary(ComponentSubmission s, Long viewerId) {
        User owner = s.getOwner();
        return new ModerationSummary(s.getPublicId(), s.getName(), s.getSlug(), s.getCategory().getName(),
                s.getAuthorName(), s.getStatus().name(), s.getLicense(), frameworks(s), tags(s), s.getUpdatesSlug(),
                s.getClaimedBy(), heldBy(s, viewerId), owner == null ? null : owner.getUsername(),
                s.isLegacyUnclaimed(), s.getSubmittedAt(), s.getUpdatedAt(), s.getReviewedAt());
    }

    /** True when `viewerId` is the moderator account that holds this review. */
    public static boolean heldBy(ComponentSubmission s, Long viewerId) {
        return viewerId != null && viewerId.equals(s.getClaimedByUserId());
    }

    /** The contributor sees only feedback a moderator wrote for them; internal notes are dropped here. */
    public SubmissionHistoryResponse toPublicHistory(SubmissionHistory h) {
        return new SubmissionHistoryResponse(name(h.getPreviousStatus()), h.getNewStatus().name(),
                h.isFeedbackPublic() ? h.getFeedback() : null, h.getChangedAt());
    }

    public ModerationHistoryEntry toModerationHistory(SubmissionHistory h) {
        return new ModerationHistoryEntry(name(h.getPreviousStatus()), h.getNewStatus().name(), h.getFeedback(),
                h.isFeedbackPublic(), h.getChangedBy(), h.getChangedAt());
    }

    /** Only for REJECTED submissions (kept for older clients; `feedback` covers every case). */
    private static String rejectionReason(ComponentSubmission s) {
        return s.getStatus() == SubmissionStatus.REJECTED ? s.getRejectionReason() : null;
    }

    /** The latest message a moderator wrote for the contributor: a rejection reason or the requested changes. */
    private static String feedback(ComponentSubmission s) {
        SubmissionStatus status = s.getStatus();
        return status == SubmissionStatus.REJECTED || status == SubmissionStatus.CHANGES_REQUESTED
                ? s.getRejectionReason() : null;
    }

    /** Only an owner can edit; a legacy submission must be linked to an account first. */
    private static boolean canEdit(ComponentSubmission s) {
        return s.getOwner() != null && s.getStatus().contributorMayEdit();
    }

    private static boolean canResubmit(ComponentSubmission s) {
        return s.getOwner() != null && s.getStatus() == SubmissionStatus.CHANGES_REQUESTED;
    }

    /** Tracking tokens only matter for legacy submissions. */
    private static java.time.Instant legacyExpiry(ComponentSubmission s) {
        return s.isLegacyUnclaimed() ? s.getTrackingExpiresAt() : null;
    }

    private static String publishedSlug(ComponentSubmission s) {
        return s.getStatus() == SubmissionStatus.PUBLISHED && s.getPublishedComponent() != null
                ? s.getPublishedComponent().getSlug() : null;
    }

    private static String name(SubmissionStatus status) {
        return status == null ? null : status.name();
    }

    private static String nullToEmpty(String value) {
        return value == null ? "" : value;
    }
}
