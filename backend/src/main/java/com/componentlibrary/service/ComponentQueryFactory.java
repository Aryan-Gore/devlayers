package com.componentlibrary.service;

import com.componentlibrary.exception.InvalidRequestException;
import com.componentlibrary.validation.CatalogRules;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Turns raw request parameters into a safe {@link ComponentQuery}: invalid values are rejected with a
 * 400, the page size is capped, and sort fields come from a fixed allow-list (never from user text).
 */
@Component
public class ComponentQueryFactory {

    /** Public sort keys. */
    private static final Set<String> SORT_FIELDS = Set.of("popularity", "name", "createdAt", "updatedAt");

    private final int defaultSize;
    private final int maxSize;

    public ComponentQueryFactory(@Value("${app.catalog.default-page-size:12}") int defaultSize,
                                 @Value("${app.catalog.max-page-size:100}") int maxSize) {
        this.defaultSize = defaultSize;
        this.maxSize = maxSize;
    }

    public ComponentQuery build(Integer page, Integer size, String search, String category, List<String> frameworks,
                                List<String> tags, String sort, String direction, Boolean featured,
                                List<String> ids, boolean includeCode) {
        int pageNumber = page == null ? 0 : page;
        if (pageNumber < 0 || pageNumber > 1_000_000) {
            throw new InvalidRequestException("page must be between 0 and 1000000");
        }
        int pageSize = size == null ? defaultSize : size;
        if (pageSize < 1) {
            throw new InvalidRequestException("size must be at least 1");
        }
        pageSize = Math.min(pageSize, maxSize);

        String cleanSearch = search == null ? "" : search.trim().replaceAll("\\s+", " ");
        if (cleanSearch.length() > CatalogRules.MAX_SEARCH_LENGTH) {
            throw new InvalidRequestException("search must be at most " + CatalogRules.MAX_SEARCH_LENGTH + " characters");
        }

        String cleanCategory = category == null ? "" : category.trim();
        if (cleanCategory.length() > 80) {
            throw new InvalidRequestException("category is too long");
        }

        Set<String> canonicalFrameworks = new LinkedHashSet<>();
        for (String raw : split(frameworks, CatalogRules.MAX_FILTER_VALUES, "framework")) {
            canonicalFrameworks.add(CatalogRules.canonicalFramework(raw)
                    .orElseThrow(() -> new InvalidRequestException("Unsupported framework '" + raw + "'")));
        }

        Set<String> cleanTags = new LinkedHashSet<>();
        for (String raw : split(tags, CatalogRules.MAX_FILTER_VALUES, "tags")) {
            if (raw.length() > CatalogRules.MAX_TAG_LENGTH) {
                throw new InvalidRequestException("A tag is longer than " + CatalogRules.MAX_TAG_LENGTH + " characters");
            }
            cleanTags.add(raw.toLowerCase(Locale.ROOT));
        }

        List<String> cleanIds = new ArrayList<>();
        for (String raw : split(ids, CatalogRules.MAX_IDS, "ids")) {
            if (!CatalogRules.PUBLIC_ID.matcher(raw).matches()) {
                throw new InvalidRequestException("Invalid id '" + raw + "'");
            }
            cleanIds.add(raw);
        }

        String sortField = "popularity";
        Boolean ascending = null;
        if (sort != null && !sort.isBlank()) {
            String[] parts = sort.split(",", 2);
            sortField = parts[0].trim();
            if (parts.length == 2) {
                ascending = parseDirection(parts[1]);
            }
        }
        if (direction != null && !direction.isBlank()) {
            ascending = parseDirection(direction);
        }
        if (!SORT_FIELDS.contains(sortField)) {
            throw new InvalidRequestException("Unsupported sort '" + sortField + "'. Use popularity, name, createdAt or updatedAt.");
        }
        boolean asc = ascending != null ? ascending : "name".equals(sortField);

        return new ComponentQuery(pageNumber, pageSize, cleanSearch, cleanCategory, new ArrayList<>(canonicalFrameworks), new ArrayList<>(cleanTags),
                sortField, asc, featured, cleanIds, includeCode);
    }

    private static boolean parseDirection(String raw) {
        String value = raw.trim().toLowerCase(Locale.ROOT);
        if (value.equals("asc")) {
            return true;
        }
        if (value.equals("desc")) {
            return false;
        }
        throw new InvalidRequestException("direction must be asc or desc");
    }

    /** Accepts repeated parameters and comma-separated values, drops blanks and duplicates. */
    private static List<String> split(List<String> raw, int max, String field) {
        Set<String> values = new LinkedHashSet<>();
        if (raw != null) {
            for (String entry : raw) {
                if (entry == null) {
                    continue;
                }
                for (String part : entry.split(",")) {
                    String trimmed = part.trim();
                    if (!trimmed.isEmpty()) {
                        values.add(trimmed);
                    }
                }
            }
        }
        if (values.size() > max) {
            throw new InvalidRequestException("At most " + max + " values are allowed for " + field);
        }
        return new ArrayList<>(values);
    }
}
