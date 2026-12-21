package com.componentlibrary.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.time.Instant;

/**
 * What the contributor may see. Moderator-only notes are never part of it; the rejection reason is feedback
 * written for the contributor.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record SubmissionStatusResponse(String id, String name, String slug, String status, Instant submittedAt,
                                       Instant updatedAt, Instant reviewedAt, Instant publishedAt,
                                       String rejectionReason, String publishedSlug, Instant trackingExpiresAt) {
}
