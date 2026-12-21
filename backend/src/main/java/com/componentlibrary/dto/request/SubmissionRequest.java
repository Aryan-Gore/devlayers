package com.componentlibrary.dto.request;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import java.util.List;

/**
 * What a contributor sends. Status, ids, popularity, featured and dates are NOT accepted: unknown fields are
 * ignored, so a caller cannot set them. All checking happens in SubmissionValidator.
 */
@JsonIgnoreProperties(ignoreUnknown = true)
public record SubmissionRequest(
        String name,
        String slug,
        String description,
        String category,
        List<String> frameworks,
        List<String> tags,
        String author,
        String license,
        String previewType,
        ImportCode code,
        /** Optional: the slug of a published component this submission proposes a new version of. */
        String updatesSlug,
        /** Optional: "major", "minor" or "patch" (default minor). Only used with updatesSlug. */
        String versionBump,
        /** Required with updatesSlug: what changed. */
        String versionDescription) {
}
