package com.componentlibrary.submission;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;

class CodeHasherTest {

    @Test
    void lineEndingsAndOuterWhitespaceDoNotChangeTheHash() {
        assertEquals(CodeHasher.hash("<p>\r\nx</p>\n", "a{}", "", ""), CodeHasher.hash("  <p>\nx</p>", "a{}", null, null));
    }

    @Test
    void codeMovedBetweenPartsChangesTheHash() {
        assertNotEquals(CodeHasher.hash("ab", "", "", ""), CodeHasher.hash("a", "b", "", ""));
    }
}
