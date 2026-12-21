package com.componentlibrary.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.List;

/**
 * The public shape of a component, identical to the frontend catalog entry:
 * { id, slug, name, description, category, frameworks, tags, author, license, previewType,
 *   featured, popularity, createdAt, code }.
 * List responses omit `code.react` (and `code` entirely unless includeCode=true).
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ComponentResponse(
        String id,
        String slug,
        String name,
        String description,
        String category,
        List<String> frameworks,
        List<String> tags,
        String author,
        String license,
        String previewType,
        String version,
        boolean featured,
        int popularity,
        String createdAt,
        String updatedAt,
        CodeResponse code) {
}
