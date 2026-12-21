package com.componentlibrary.security;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class TrackingTokenServiceTest {

    private static final String SECRET = "unit-test-secret-0123456789-abcdefghijklmnop";

    @Test
    void tokensAreLongRandomAndWellFormed() {
        TrackingTokenService service = new TrackingTokenService(SECRET);
        String a = service.generate();
        String b = service.generate();
        assertNotEquals(a, b);
        assertEquals(47, a.length());                    // "dlt_" + 43 base64url chars = 256 bits
        assertTrue(TrackingTokenService.hasValidFormat(a));
        assertFalse(TrackingTokenService.hasValidFormat("dlt_short"));
        assertFalse(TrackingTokenService.hasValidFormat(null));
    }

    @Test
    void onlyAKeyedHashIsComparedAndTheSecretMatters() {
        TrackingTokenService service = new TrackingTokenService(SECRET);
        String token = service.generate();
        String hash = service.hash(token);
        assertEquals(64, hash.length());
        assertFalse(hash.contains(token));
        assertTrue(service.matches(token, hash));
        assertFalse(service.matches(service.generate(), hash));
        assertFalse(service.matches(token, null));
        // a different server secret yields a different hash for the same token
        assertNotEquals(hash, new TrackingTokenService(SECRET + "x").hash(token));
    }

    @Test
    void featureIsOffWithoutASecretAndAShortSecretIsRefused() {
        assertFalse(new TrackingTokenService("").isEnabled());
        assertFalse(new TrackingTokenService(null).isEnabled());
        assertTrue(new TrackingTokenService(SECRET).isEnabled());
        assertThrows(IllegalStateException.class, () -> new TrackingTokenService("too-short"));
    }
}
