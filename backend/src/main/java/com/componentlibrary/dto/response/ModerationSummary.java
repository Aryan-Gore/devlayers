package com.componentlibrary.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.time.Instant;
import java.util.List;

/**
 * Lightweight queue row: no code. `submittedBy` is the contributor's username (null for legacy submissions made
 * before accounts existed); `claimedByMe` is true when the signed-in moderator holds the review.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ModerationSummary(String id, String name, String slug, String category, String author, String status,
                                String license, List<String> frameworks, List<String> tags, String updatesSlug,
                                String claimedBy, boolean claimedByMe, String submittedBy, boolean legacy,
                                Instant submittedAt, Instant updatedAt, Instant reviewedAt) {
}
