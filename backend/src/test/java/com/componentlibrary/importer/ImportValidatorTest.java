package com.componentlibrary.importer;

import com.componentlibrary.dto.request.ImportCode;
import com.componentlibrary.dto.request.ImportItem;
import com.componentlibrary.entity.Category;
import jakarta.validation.Validation;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ImportValidatorTest {

    private final ImportValidator validator =
            new ImportValidator(Validation.buildDefaultValidatorFactory().getValidator());

    private Map<String, Category> categories() {
        Category cards = new Category();
        cards.setName("Cards");
        cards.setSlug("cards");
        return Map.of("cards", cards);
    }

    private ImportItem item(String slug, List<String> frameworks, ImportCode code) {
        return new ImportItem("cmp-1", "Glass Card", slug, "A translucent card with a blurred backdrop.", "Cards",
                frameworks, List.of("Glass Effect", "glass effect", "modern"), null, "MIT", "card", null, null, null,
                "2026-03-10", code);
    }

    @Test
    void acceptsAValidEntryAndNormalizesIt() {
        var result = validator.validate(
                item("glass-card", List.of("css", "html"), new ImportCode(" <div></div> ", "div{}", "", "")), categories());
        assertTrue(result.valid(), () -> result.errors().toString());
        var value = result.value();
        assertEquals(List.of("HTML", "CSS"), value.frameworks());
        assertEquals(List.of("glass-effect", "modern"), value.tags());
        assertEquals("DevLayers", value.author());
        assertEquals("<div></div>", value.html());
        assertEquals(0, value.popularity());
    }

    @Test
    void rejectsFrameworkCodeMismatches() {
        var missing = validator.validate(
                item("glass-card", List.of("HTML", "CSS"), new ImportCode("<div></div>", "", "", "")), categories());
        assertTrue(missing.errors().contains("CSS is listed but has no code"));

        var extra = validator.validate(
                item("glass-card", List.of("HTML"), new ImportCode("<div></div>", "", "", "export default 1")), categories());
        assertTrue(extra.errors().contains("React code is present but React is not listed in frameworks"));
    }

    @Test
    void rejectsReservedSlugsUnknownCategoriesAndLicenses() {
        ImportItem bad = new ImportItem(null, "X", "featured", "A description that is long enough.", "Nope",
                List.of("HTML", "Vue"), List.of(), null, "Proprietary", "weird", null, null, null, null,
                new ImportCode("<p></p>", "", "", ""));
        var result = validator.validate(bad, categories());
        assertFalse(result.valid());
        assertTrue(result.errors().contains("slug 'featured' is reserved"));
        assertTrue(result.errors().contains("category 'Nope' does not exist"));
        assertTrue(result.errors().contains("framework 'Vue' is not supported"));
        assertTrue(result.errors().stream().anyMatch(m -> m.startsWith("license must be one of")));
        assertTrue(result.errors().stream().anyMatch(m -> m.startsWith("previewType must be one of")));
    }

    @Test
    void reportsBeanValidationProblems() {
        ImportItem bad = new ImportItem("bad id", "", "Not A Slug", "short", "Cards", List.of(), List.of(), null, "MIT", "card",
                null, -5, null, "not-a-date", null);
        var result = validator.validate(bad, categories());
        assertTrue(result.errors().contains("name is required"));
        assertTrue(result.errors().contains("slug may only contain lowercase letters, digits and single hyphens"));
        assertTrue(result.errors().contains("description must be 20 to 300 characters"));
        assertTrue(result.errors().contains("at least one framework is required"));
        assertTrue(result.errors().contains("popularity must not be negative"));
        assertTrue(result.errors().contains("code is required"));
        assertTrue(result.errors().contains("createdAt must be yyyy-MM-dd or an ISO-8601 instant"));
    }

    @Test
    void nullEntriesAreInvalid() {
        assertFalse(validator.validate(null, categories()).valid());
    }
}
