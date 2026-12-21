package com.componentlibrary.security;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class ModeratorAccessInterceptorTest {

    @Test
    void actorLabelsAreSanitizedAndNeverTrustedAsIdentity() {
        assertEquals("moderator:Ada Lovelace", ModeratorAccessInterceptor.actorLabel("Ada Lovelace"));
        assertEquals("moderator", ModeratorAccessInterceptor.actorLabel(null));
        assertEquals("moderator", ModeratorAccessInterceptor.actorLabel("   "));
        assertEquals("moderator", ModeratorAccessInterceptor.actorLabel("x\ny"));           // log injection
        assertEquals("moderator", ModeratorAccessInterceptor.actorLabel("<script>"));
        assertEquals("moderator", ModeratorAccessInterceptor.actorLabel("a".repeat(41)));
    }

    @Test
    void aShortConfiguredTokenIsRefusedAtStartup() {
        assertThrows(IllegalStateException.class,
                () -> new ModeratorAccessInterceptor("short", new RateLimiter(), new ClientIp(false), 100, 10, 600));
    }
}
