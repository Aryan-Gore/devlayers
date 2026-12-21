package com.componentlibrary.entity;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class SemVerTest {

    @Test
    void parsesAndBumps() {
        SemVer v = SemVer.parse("1.4.2");
        assertEquals("2.0.0", v.bump("major").toString());
        assertEquals("1.5.0", v.bump("minor").toString());
        assertEquals("1.4.3", v.bump("patch").toString());
        assertThrows(IllegalArgumentException.class, () -> v.bump("huge"));
    }

    @Test
    void comparesNumericallyNotAlphabetically() {
        assertTrue(SemVer.parse("1.10.0").compareTo(SemVer.parse("1.9.0")) > 0);
        assertTrue(SemVer.parse("2.0.0").compareTo(SemVer.parse("1.99.99")) > 0);
    }

    @Test
    void rejectsAnythingElse() {
        for (String bad : new String[]{"1.0", "v1.0.0", "1.0.0-beta", "01.0.0", "1.0.0.0", "", "latest", "1.0.-1"}) {
            assertFalse(SemVer.isValid(bad), bad);
        }
        assertFalse(SemVer.isValid(null));
    }
}
