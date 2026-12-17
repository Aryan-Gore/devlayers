package com.componentlibrary.specification;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ComponentSpecificationsTest {

    @Test
    void escapesLikeWildcards() {
        assertEquals("100\\%", ComponentSpecifications.escapeLike("100%"));
        assertEquals("a\\_b", ComponentSpecifications.escapeLike("a_b"));
        assertEquals("a\\\\b", ComponentSpecifications.escapeLike("a\\b"));
    }

    @Test
    void splitsSearchIntoLowercaseTerms() {
        assertEquals(List.of("glass", "card"), ComponentSpecifications.splitTerms("  Glass   CARD "));
        assertTrue(ComponentSpecifications.splitTerms("   ").isEmpty());
        assertTrue(ComponentSpecifications.splitTerms(null).isEmpty());
    }
}
