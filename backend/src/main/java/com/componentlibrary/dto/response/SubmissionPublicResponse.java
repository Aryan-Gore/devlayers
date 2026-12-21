package com.componentlibrary.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.time.Instant;
import java.util.List;

/** Contributor-facing view of a submission: metadata and status, no code and no moderator notes. */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record SubmissionPublicResponse(String id, String name, String slug, String description, String category,
                                       List<String> frameworks, List<String> tags, String author, String license,
                                       String previewType, String updatesSlug, String status, Instant submittedAt,
                                       Instant updatedAt, Instant reviewedAt, Instant publishedAt,
                                       String rejectionReason, String publishedSlug, Instant trackingExpiresAt) {
}
