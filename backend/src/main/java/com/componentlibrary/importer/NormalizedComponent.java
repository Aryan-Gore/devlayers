package com.componentlibrary.importer;

import com.componentlibrary.entity.Category;
import com.componentlibrary.entity.ComponentStatus;

import java.time.Instant;
import java.util.List;

/** A validated, normalized import entry, ready to be persisted. */
public record NormalizedComponent(
        String externalId,
        String slug,
        String name,
        String description,
        Category category,
        List<String> frameworks,
        List<String> tags,
        String author,
        String license,
        String previewType,
        boolean featured,
        int popularity,
        ComponentStatus status,
        Instant createdAt,
        String html,
        String css,
        String javascript,
        String react) {
}
