package com.componentlibrary.dto.request;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.util.List;

/**
 * One component in an import file, the same shape the Studio exports. Unknown fields are ignored,
 * and nothing in it is ever executed. Per-item validation problems are reported per item.
 */
@JsonIgnoreProperties(ignoreUnknown = true)
public record ImportItem(
        @Size(max = 64, message = "id must be at most 64 characters")
        @Pattern(regexp = "^[A-Za-z0-9][A-Za-z0-9_-]*$", message = "id may only contain letters, digits, '-' and '_'")
        String id,
        @NotBlank(message = "name is required")
        @Size(max = 60, message = "name must be at most 60 characters")
        String name,
        @NotBlank(message = "slug is required")
        @Size(max = 60, message = "slug must be at most 60 characters")
        @Pattern(regexp = "^[a-z0-9]+(?:-[a-z0-9]+)*$", message = "slug may only contain lowercase letters, digits and single hyphens")
        String slug,
        @NotBlank(message = "description is required")
        @Size(min = 20, max = 300, message = "description must be 20 to 300 characters")
        String description,
        @NotBlank(message = "category is required")
        String category,
        @NotEmpty(message = "at least one framework is required")
        @Size(max = 4, message = "at most 4 frameworks")
        List<String> frameworks,
        @Size(max = 8, message = "at most 8 tags")
        List<@Size(max = 40, message = "a tag is longer than 40 characters") String> tags,
        @Size(max = 80, message = "author must be at most 80 characters")
        String author,
        @NotBlank(message = "license is required")
        @Size(max = 40, message = "license must be at most 40 characters")
        String license,
        @NotBlank(message = "previewType is required")
        String previewType,
        Boolean featured,
        @Min(value = 0, message = "popularity must not be negative")
        @Max(value = 1000000, message = "popularity is too large")
        Integer popularity,
        String status,
        String createdAt,
        @NotNull(message = "code is required")
        @Valid
        ImportCode code) {
}
