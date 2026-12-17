package com.componentlibrary.service;

import com.componentlibrary.exception.InvalidRequestException;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ComponentQueryFactoryTest {

    private final ComponentQueryFactory factory = new ComponentQueryFactory(12, 100);

    private ComponentQuery build(Integer page, Integer size, String search, List<String> frameworks, List<String> tags,
                                 String sort, String direction) {
        return factory.build(page, size, search, null, frameworks, tags, sort, direction, null, null, false);
    }

    @Test
    void appliesDefaults() {
        ComponentQuery query = build(null, null, null, null, null, null, null);
        assertEquals(0, query.page());
        assertEquals(12, query.size());
        assertEquals("popularity", query.sortField());
        assertFalse(query.ascending());
        assertTrue(query.frameworks().isEmpty());
    }

    @Test
    void capsThePageSizeAndRejectsNonsense() {
        assertEquals(100, build(0, 5000, null, null, null, null, null).size());
        assertThrows(InvalidRequestException.class, () -> build(-1, 10, null, null, null, null, null));
        assertThrows(InvalidRequestException.class, () -> build(0, 0, null, null, null, null, null));
        assertThrows(InvalidRequestException.class, () -> build(2_000_000_000, 100, null, null, null, null, null));
    }

    @Test
    void parsesSortAndDirectionFromEitherForm() {
        ComponentQuery combined = build(0, 10, null, null, null, "name,desc", null);
        assertEquals("name", combined.sortField());
        assertFalse(combined.ascending());

        ComponentQuery separate = build(0, 10, null, null, null, "createdAt", "asc");
        assertTrue(separate.ascending());

        assertTrue(build(0, 10, null, null, null, "name", null).ascending(), "name defaults to ascending");
        assertThrows(InvalidRequestException.class, () -> build(0, 10, null, null, null, "id; drop table", null));
        assertThrows(InvalidRequestException.class, () -> build(0, 10, null, null, null, "name", "up"));
    }

    @Test
    void normalizesFrameworksAndTags() {
        ComponentQuery query = build(0, 10, "  two   words ", List.of("react, JAVASCRIPT", "React"), List.of("Modern,glass", "modern"), null, null);
        assertEquals("two words", query.search());
        assertEquals(List.of("React", "JavaScript"), query.frameworks());
        assertEquals(List.of("modern", "glass"), query.tags());
        assertThrows(InvalidRequestException.class, () -> build(0, 10, null, List.of("Vue"), null, null, null));
    }

    @Test
    void limitsSearchLengthAndFilterCounts() {
        assertThrows(InvalidRequestException.class, () -> build(0, 10, "x".repeat(101), null, null, null, null));
        List<String> many = List.of("a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k");
        assertThrows(InvalidRequestException.class, () -> build(0, 10, null, null, many, null, null));
    }

    @Test
    void rejectsMalformedIds() {
        assertThrows(InvalidRequestException.class,
                () -> factory.build(0, 10, null, null, null, null, null, null, null, List.of("bad id!"), false));
    }
}
