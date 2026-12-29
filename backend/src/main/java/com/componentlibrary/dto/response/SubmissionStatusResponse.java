package com.componentlibrary.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.time.Instant;

/**
 * What the contributor may see. Moderator-only notes are never part of it: `feedback` is the latest message a
 * moderator wrote FOR the contributor (why it was rejected, or which changes are requested). `rejectionReason`
 * repeats it for REJECTED submissions (kept for older clients). `trackingExpiresAt` is only set on legacy
 * submissions that are still read with a tracking token.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record SubmissionStatusResponse(String id, String name, String slug, String status, Instant submittedAt,
                                       Instant updatedAt, Instant reviewedAt, Instant publishedAt,
                                       String rejectionReason, String feedback, String publishedSlug,
                                       boolean canEdit, boolean canResubmit, boolean legacy,
                                       Instant trackingExpiresAt) {
}
