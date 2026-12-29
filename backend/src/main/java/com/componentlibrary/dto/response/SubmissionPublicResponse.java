package com.componentlibrary.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.time.Instant;
import java.util.List;

/**
 * The contributor's own view of a submission: metadata, status, review feedback and the code they submitted (so
 * they can edit it). No moderator notes, no account data of other people. Only the owner (or, for legacy
 * submissions, the holder of the tracking token) can read it.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record SubmissionPublicResponse(String id, String name, String slug, String description, String category,
                                       List<String> frameworks, List<String> tags, String author, String license,
                                       String previewType, String updatesSlug, String versionBump,
                                       String versionDescription, String status, Instant submittedAt,
                                       Instant updatedAt, Instant reviewedAt, Instant publishedAt,
                                       String rejectionReason, String feedback, String publishedSlug,
                                       boolean canEdit, boolean canResubmit, boolean legacy,
                                       Instant trackingExpiresAt, CodeResponse code) {
}
