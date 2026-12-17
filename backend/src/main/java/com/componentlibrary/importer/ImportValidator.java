package com.componentlibrary.importer;

import com.componentlibrary.dto.request.ImportCode;
import com.componentlibrary.dto.request.ImportItem;
import com.componentlibrary.entity.Category;
import com.componentlibrary.entity.ComponentStatus;
import com.componentlibrary.validation.CatalogRules;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validator;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;

/** Validates one import entry: Bean Validation first, then the catalog rules. Pure: no database access. */
@Component
public class ImportValidator {

    public static final String DEFAULT_AUTHOR = "DevLayers";

    private final Validator validator;

    public ImportValidator(Validator validator) {
        this.validator = validator;
    }

    /** Either `errors` is non-empty, or `value` is set. */
    public record Result(List<String> errors, NormalizedComponent value) {
        public boolean valid() {
            return errors.isEmpty();
        }
    }

    /** @param categories category name (lowercase) to category */
    public Result validate(ImportItem item, Map<String, Category> categories) {
        if (item == null) {
            return new Result(List.of("entry is empty"), null);
        }

        Set<String> errors = new TreeSet<>();
        for (ConstraintViolation<ImportItem> violation : validator.validate(item)) {
            errors.add(violation.getMessage());
        }

        Category category = item.category() == null ? null : categories.get(item.category().trim().toLowerCase(Locale.ROOT));
        if (item.category() != null && !item.category().isBlank() && category == null) {
            errors.add("category '" + item.category() + "' does not exist");
        }
        if (item.license() != null && !CatalogRules.LICENSES.contains(item.license())) {
            errors.add("license must be one of " + String.join(", ", new TreeSet<>(CatalogRules.LICENSES)));
        }
        if (item.previewType() != null && !CatalogRules.PREVIEW_TYPES.contains(item.previewType())) {
            errors.add("previewType must be one of " + String.join(", ", new TreeSet<>(CatalogRules.PREVIEW_TYPES)));
        }
        if (item.slug() != null && CatalogRules.RESERVED_SLUGS.contains(item.slug())) {
            errors.add("slug '" + item.slug() + "' is reserved");
        }

        List<String> frameworks = canonicalFrameworks(item.frameworks(), errors);
        ImportCode code = item.code() == null ? new ImportCode(null, null, null, null) : item.code();
        String html = clean(code.html());
        String css = clean(code.css());
        String javascript = clean(code.javascript());
        String react = clean(code.react());

        if (item.code() != null && html.isEmpty()) {
            errors.add("code.html is required");
        }
        checkFramework(frameworks, "HTML", html, errors);
        checkFramework(frameworks, "CSS", css, errors);
        checkFramework(frameworks, "JavaScript", javascript, errors);
        checkFramework(frameworks, "React", react, errors);

        ComponentStatus status = ComponentStatus.PUBLISHED;
        if (item.status() != null && !item.status().isBlank()) {
            try {
                status = ComponentStatus.valueOf(item.status().trim().toUpperCase(Locale.ROOT));
            } catch (IllegalArgumentException ex) {
                errors.add("status must be DRAFT, PUBLISHED or ARCHIVED");
            }
        }

        Instant createdAt = parseCreatedAt(item.createdAt(), errors);

        if (!errors.isEmpty()) {
            return new Result(new ArrayList<>(errors), null);
        }

        NormalizedComponent value = new NormalizedComponent(
                item.id() == null || item.id().isBlank() ? null : item.id().trim(),
                item.slug(),
                item.name().trim(),
                item.description().trim(),
                category,
                frameworks,
                normalizeTags(item.tags()),
                item.author() == null || item.author().isBlank() ? DEFAULT_AUTHOR : item.author().trim(),
                item.license(),
                item.previewType(),
                Boolean.TRUE.equals(item.featured()),
                item.popularity() == null ? 0 : item.popularity(),
                status,
                createdAt,
                html,
                css,
                javascript,
                react);
        return new Result(List.of(), value);
    }

    private static List<String> canonicalFrameworks(List<String> raw, Set<String> errors) {
        Set<String> wanted = new LinkedHashSet<>();
        if (raw != null) {
            for (String name : raw) {
                CatalogRules.canonicalFramework(name).ifPresentOrElse(wanted::add,
                        () -> errors.add("framework '" + name + "' is not supported"));
            }
        }
        // Keep the canonical display order regardless of the input order.
        List<String> ordered = new ArrayList<>();
        for (String name : CatalogRules.FRAMEWORKS) {
            if (wanted.contains(name)) {
                ordered.add(name);
            }
        }
        return ordered;
    }

    /** A framework is listed if and only if its code exists (the same rule as the Studio). */
    private static void checkFramework(List<String> frameworks, String name, String code, Set<String> errors) {
        boolean listed = frameworks.contains(name);
        if (listed && code.isEmpty()) {
            errors.add(name + " is listed but has no code");
        }
        if (!listed && !code.isEmpty()) {
            errors.add(name + " code is present but " + name + " is not listed in frameworks");
        }
    }

    static List<String> normalizeTags(List<String> raw) {
        Set<String> tags = new LinkedHashSet<>();
        if (raw != null) {
            for (String tag : raw) {
                String normalized = tag == null ? "" : tag.trim().toLowerCase(Locale.ROOT).replaceAll("\\s+", "-");
                if (!normalized.isEmpty()) {
                    tags.add(normalized);
                }
            }
        }
        return new ArrayList<>(tags);
    }

    private static Instant parseCreatedAt(String raw, Set<String> errors) {
        if (raw == null || raw.isBlank()) {
            return Instant.now();
        }
        String value = raw.trim();
        try {
            if (value.length() == 10) {
                return LocalDate.parse(value).atStartOfDay(ZoneOffset.UTC).toInstant();
            }
            return Instant.parse(value);
        } catch (DateTimeParseException ex) {
            errors.add("createdAt must be yyyy-MM-dd or an ISO-8601 instant");
            return null;
        }
    }

    private static String clean(String value) {
        return value == null ? "" : value.trim();
    }
}
