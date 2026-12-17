package com.componentlibrary.validation;

import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;

/** The catalog rules shared by the importer and request validation. They mirror the frontend validators. */
public final class CatalogRules {

    /** Canonical framework names, in display order. */
    public static final List<String> FRAMEWORKS = List.of("HTML", "CSS", "JavaScript", "React");

    public static final Set<String> LICENSES =
            Set.of("MIT", "Apache-2.0", "BSD-3-Clause", "ISC", "CC0-1.0", "Unlicense");

    public static final Set<String> PREVIEW_TYPES = Set.of("inline", "card", "wide", "overlay", "full");

    /** Slugs that would collide with fixed API routes such as /components/featured. */
    public static final Set<String> RESERVED_SLUGS =
            Set.of("featured", "popular", "recent", "categories", "facets", "stats");

    public static final Pattern SLUG = Pattern.compile("^[a-z0-9]+(?:-[a-z0-9]+)*$");
    public static final Pattern PUBLIC_ID = Pattern.compile("^[a-z0-9][a-z0-9_-]{0,63}$", Pattern.CASE_INSENSITIVE);

    public static final int MAX_NAME = 60;
    public static final int MAX_DESCRIPTION = 300;
    public static final int MIN_DESCRIPTION = 20;
    public static final int MAX_TAGS = 8;
    public static final int MAX_TAG_LENGTH = 40;
    public static final int MAX_CODE_CHARS = 60000;
    public static final int MAX_SEARCH_LENGTH = 100;
    public static final int MAX_FILTER_VALUES = 10;
    public static final int MAX_IDS = 100;

    private CatalogRules() {
    }

    /** Case-insensitive lookup of the canonical framework name. */
    public static Optional<String> canonicalFramework(String value) {
        if (value == null) {
            return Optional.empty();
        }
        String lower = value.trim().toLowerCase(Locale.ROOT);
        return FRAMEWORKS.stream().filter(name -> name.toLowerCase(Locale.ROOT).equals(lower)).findFirst();
    }
}
