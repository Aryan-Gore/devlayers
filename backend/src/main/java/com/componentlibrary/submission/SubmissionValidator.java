package com.componentlibrary.submission;

import com.componentlibrary.dto.request.ImportCode;
import com.componentlibrary.dto.request.ImportItem;
import com.componentlibrary.dto.request.SubmissionRequest;
import com.componentlibrary.entity.Category;
import com.componentlibrary.exception.ValidationFailedException;
import com.componentlibrary.importer.ImportValidator;
import com.componentlibrary.importer.NormalizedComponent;
import com.componentlibrary.validation.CatalogRules;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * The backend's own check of a submission. It reuses the importer's rules (so contributions and the admin
 * import obey ONE schema) and adds the rules that only matter for public input. Nothing the frontend checked
 * is trusted. It is pure: no database access, nothing is executed.
 */
@Component
public class SubmissionValidator {

    public static final Pattern TAG = Pattern.compile("^[a-z0-9][a-z0-9-]{0,29}$");
    public static final int MAX_AUTHOR = 80;
    public static final int MIN_AUTHOR = 2;
    public static final int MAX_VERSION_DESCRIPTION = 300;
    public static final int MIN_VERSION_DESCRIPTION = 5;
    private static final Set<String> BUMPS = Set.of("major", "minor", "patch");

    private final ImportValidator importValidator;

    public SubmissionValidator(ImportValidator importValidator) {
        this.importValidator = importValidator;
    }

    /** A valid submission, normalized. */
    public record Validated(NormalizedComponent value, String updatesSlug, String versionBump,
                            String versionDescription) {
        public boolean isUpdate() {
            return updatesSlug != null;
        }
    }

    /** Either `errors` is non-empty, or `value` is set. */
    public record Outcome(List<String> errors, Validated value) {
        public boolean valid() {
            return errors.isEmpty();
        }
    }

    /** @param categories category name (lower case) to category */
    public Validated validate(SubmissionRequest request, Map<String, Category> categories) {
        Outcome outcome = check(request, categories);
        if (!outcome.valid()) {
            throw new ValidationFailedException(outcome.errors());
        }
        return outcome.value();
    }

    public Outcome check(SubmissionRequest request, Map<String, Category> categories) {
        if (request == null) {
            return new Outcome(List.of("a submission is required"), null);
        }
        List<String> errors = new ArrayList<>();

        ImportItem item = new ImportItem(null, request.name(), request.slug(), request.description(),
                request.category(), request.frameworks(), request.tags(), request.author(), request.license(),
                request.previewType(), null, null, null, null, request.code());
        ImportValidator.Result base = importValidator.validate(item, categories);
        errors.addAll(base.errors());

        // --- fields only public input needs --------------------------------------------------------
        String author = request.author() == null ? "" : request.author().trim();
        if (author.isEmpty()) {
            errors.add("author is required");
        } else if (author.length() < MIN_AUTHOR || author.length() > MAX_AUTHOR) {
            errors.add("author must be " + MIN_AUTHOR + " to " + MAX_AUTHOR + " characters");
        } else if (author.equalsIgnoreCase(ImportValidator.DEFAULT_AUTHOR)) {
            errors.add("author '" + ImportValidator.DEFAULT_AUTHOR + "' is reserved for official components");
        }

        checkSingleLine("name", request.name(), errors);
        checkSingleLine("slug", request.slug(), errors);
        checkSingleLine("author", request.author(), errors);
        checkSingleLine("category", request.category(), errors);
        checkSingleLine("license", request.license(), errors);
        checkSingleLine("previewType", request.previewType(), errors);
        if (hasControlCharacters(request.description(), true)) {
            errors.add("description contains control characters");
        }

        List<String> rawTags = request.tags() == null ? List.of() : request.tags();
        List<String> tags = new ArrayList<>();
        for (String tag : rawTags) {
            String normalized = tag == null ? "" : tag.trim().toLowerCase(Locale.ROOT).replaceAll("\\s+", "-");
            if (normalized.isEmpty()) {
                continue;
            }
            if (!TAG.matcher(normalized).matches()) {
                errors.add("tag '" + printable(tag) + "' is not valid (lowercase letters, digits and hyphens, max 30 characters)");
            } else if (!tags.contains(normalized)) {
                tags.add(normalized);
            }
        }
        if (tags.isEmpty()) {
            errors.add("at least one tag is required");
        }

        ImportCode code = request.code();
        if (code != null) {
            for (String[] part : new String[][]{{"html", code.html()}, {"css", code.css()},
                    {"javascript", code.javascript()}, {"react", code.react()}}) {
                if (part[1] != null && part[1].indexOf('\u0000') >= 0) {
                    errors.add("code." + part[0] + " contains a null character");
                }
            }
        }

        // --- version information (only for updates) ---------------------------------------------------
        String updatesSlug = blankToNull(request.updatesSlug());
        String bump = blankToNull(request.versionBump());
        String versionDescription = blankToNull(request.versionDescription());
        if (updatesSlug == null) {
            if (bump != null) {
                errors.add("versionBump can only be used together with updatesSlug");
            }
            if (versionDescription != null) {
                errors.add("versionDescription can only be used together with updatesSlug");
            }
        } else {
            if (!CatalogRules.SLUG.matcher(updatesSlug).matches() || updatesSlug.length() > 60) {
                errors.add("updatesSlug is not a valid slug");
            } else if (request.slug() != null && !request.slug().equals(updatesSlug)) {
                errors.add("slug must equal updatesSlug when proposing an update");
            }
            if (bump == null) {
                bump = "minor";
            } else if (!BUMPS.contains(bump.toLowerCase(Locale.ROOT))) {
                errors.add("versionBump must be major, minor or patch");
            } else {
                bump = bump.toLowerCase(Locale.ROOT);
            }
            if (versionDescription == null) {
                errors.add("versionDescription is required when proposing an update");
            } else if (versionDescription.length() < MIN_VERSION_DESCRIPTION
                    || versionDescription.length() > MAX_VERSION_DESCRIPTION) {
                errors.add("versionDescription must be " + MIN_VERSION_DESCRIPTION + " to " + MAX_VERSION_DESCRIPTION + " characters");
            } else if (hasControlCharacters(versionDescription, true)) {
                errors.add("versionDescription contains control characters");
            }
        }

        if (!errors.isEmpty() || base.value() == null) {
            return new Outcome(errors.stream().distinct().toList(), null);
        }
        NormalizedComponent value = base.value();
        if (!value.frameworks().contains("HTML")) {
            errors.add("HTML is required: the live preview runs the HTML/CSS/JavaScript version");
            return new Outcome(errors, null);
        }
        // Rebuild with the submission-specific normalization (author, tags).
        NormalizedComponent normalized = new NormalizedComponent(null, value.slug(), value.name(), value.description(),
                value.category(), value.frameworks(), List.copyOf(tags), author, value.license(), value.previewType(),
                false, 0, value.status(), value.createdAt(),
                CodeHasher.normalize(value.html()), CodeHasher.normalize(value.css()),
                CodeHasher.normalize(value.javascript()), CodeHasher.normalize(value.react()));
        return new Outcome(List.of(), new Validated(normalized, updatesSlug, bump, versionDescription));
    }

    private static void checkSingleLine(String field, String value, List<String> errors) {
        if (hasControlCharacters(value, false)) {
            errors.add(field + " contains control characters");
        }
    }

    private static boolean hasControlCharacters(String value, boolean allowNewlines) {
        if (value == null) {
            return false;
        }
        return value.chars().anyMatch(c -> Character.isISOControl(c)
                && !(allowNewlines && (c == '\n' || c == '\r' || c == '\t')));
    }

    private static String printable(String value) {
        String text = value == null ? "" : value.replaceAll("\\p{Cntrl}", "?");
        return text.length() > 40 ? text.substring(0, 40) + "…" : text;
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
