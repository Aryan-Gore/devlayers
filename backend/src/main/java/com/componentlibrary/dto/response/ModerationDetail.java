package com.componentlibrary.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.time.Instant;
import java.util.List;

/** Everything a moderator needs. The code is loaded only for this single-submission view. */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ModerationDetail(String id, String name, String slug, String description, String category,
                               String author, String license, String previewType, List<String> frameworks,
                               List<String> tags, String status, String updatesSlug, String versionBump,
                               String versionDescription, String claimedBy, Instant submittedAt, Instant updatedAt,
                               Instant reviewedAt, Instant publishedAt, String rejectionReason, boolean publiclyVisible,
                               String publishedSlug, List<String> validationProblems, List<String> warnings,
                               CodeResponse code, List<ModerationHistoryEntry> history) {
}
