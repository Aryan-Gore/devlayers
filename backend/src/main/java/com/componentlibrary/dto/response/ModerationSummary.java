package com.componentlibrary.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.time.Instant;
import java.util.List;

/** Lightweight queue row: no code. */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ModerationSummary(String id, String name, String slug, String category, String author, String status,
                                String license, List<String> frameworks, List<String> tags, String updatesSlug,
                                String claimedBy, Instant submittedAt, Instant updatedAt) {
}
