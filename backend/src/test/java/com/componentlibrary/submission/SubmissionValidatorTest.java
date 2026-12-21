package com.componentlibrary.submission;

import com.componentlibrary.dto.request.ImportCode;
import com.componentlibrary.dto.request.SubmissionRequest;
import com.componentlibrary.entity.Category;
import com.componentlibrary.exception.ValidationFailedException;
import com.componentlibrary.importer.ImportValidator;
import jakarta.validation.Validation;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class SubmissionValidatorTest {

    private final SubmissionValidator validator =
            new SubmissionValidator(new ImportValidator(Validation.buildDefaultValidatorFactory().getValidator()));
    private final Map<String, Category> categories = Map.of("forms", category());

    private static Category category() {
        Category category = new Category();
        category.setName("Forms");
        category.setSlug("forms");
        return category;
    }

    private SubmissionRequest valid() {
        return new SubmissionRequest("Nice Input", "nice-input", "An input with a floating label for the tests.",
                "forms", List.of("css", "HTML"), List.of("Floating Label", "forms", "forms"), "  Ada  ", "MIT", "card",
                new ImportCode("<input>\r\n", "input{}", "", ""), null, null, null);
    }

    @Test
    void aValidSubmissionIsNormalized() {
        SubmissionValidator.Validated validated = validator.validate(valid(), categories);
        assertEquals(List.of("HTML", "CSS"), validated.value().frameworks());         // canonical names and order
        assertEquals(List.of("floating-label", "forms"), validated.value().tags());   // lower case, hyphens, no duplicates
        assertEquals("Ada", validated.value().author());
        assertEquals("<input>", validated.value().html());                            // CRLF and trailing space removed
        assertFalse(validated.value().featured());
        assertEquals(0, validated.value().popularity());
        assertFalse(validated.isUpdate());
    }

    @Test
    void aNullRequestIsAProblemNotACrash() {
        assertFalse(validator.check(null, categories).valid());
    }

    @Test
    void problemsAreAllReportedTogether() {
        SubmissionRequest bad = new SubmissionRequest("", "Bad Slug", "short", "nope", List.of(), List.of(), "",
                "GPL", "gigantic", null, null, null, null);
        ValidationFailedException ex = assertThrows(ValidationFailedException.class, () -> validator.validate(bad, categories));
        assertTrue(ex.getDetails().size() >= 8, ex.getDetails().toString());
        assertTrue(ex.getDetails().contains("name is required"));
        assertTrue(ex.getDetails().contains("author is required"));
        assertTrue(ex.getDetails().contains("at least one tag is required"));
    }

    @Test
    void nullBytesInCodeAreRejected() {
        SubmissionRequest request = new SubmissionRequest("Nice Input", "nice-input", "An input with a floating label for the tests.",
                "forms", List.of("HTML"), List.of("x"), "Ada", "MIT", "card", new ImportCode("<p>\u0000</p>", "", "", ""),
                null, null, null);
        assertTrue(validator.check(request, categories).errors().contains("code.html contains a null character"));
    }

    @Test
    void updatesDefaultToAMinorBumpAndNeedADescription() {
        SubmissionRequest base = valid();
        SubmissionRequest update = new SubmissionRequest(base.name(), "nice-input", base.description(), base.category(),
                base.frameworks(), base.tags(), base.author(), base.license(), base.previewType(), base.code(),
                "nice-input", null, "Added a disabled state");
        SubmissionValidator.Validated validated = validator.validate(update, categories);
        assertTrue(validated.isUpdate());
        assertEquals("minor", validated.versionBump());

        SubmissionRequest mismatch = new SubmissionRequest(base.name(), "other-slug", base.description(), base.category(),
                base.frameworks(), base.tags(), base.author(), base.license(), base.previewType(), base.code(),
                "nice-input", "huge", "ok");
        List<String> errors = validator.check(mismatch, categories).errors();
        assertTrue(errors.contains("slug must equal updatesSlug when proposing an update"));
        assertTrue(errors.contains("versionBump must be major, minor or patch"));
    }
}
