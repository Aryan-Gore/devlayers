package com.componentlibrary.security;

import com.componentlibrary.exception.TooManyRequestsException;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class RateLimiterTest {

    private static final class MutableClock extends Clock {
        long now = 1_000_000;

        @Override public java.time.ZoneId getZone() { return ZoneOffset.UTC; }
        @Override public Clock withZone(java.time.ZoneId zone) { return this; }
        @Override public Instant instant() { return Instant.ofEpochMilli(now); }
        @Override public long millis() { return now; }
    }

    @Test
    void allowsUpToTheLimitThenBlocksUntilTheWindowEnds() {
        MutableClock clock = new MutableClock();
        RateLimiter limiter = new RateLimiter(clock);
        Duration window = Duration.ofMinutes(10);
        for (int i = 0; i < 3; i++) {
            assertDoesNotThrow(() -> limiter.hit("scope", "1.2.3.4", 3, window));
        }
        TooManyRequestsException blocked =
                assertThrows(TooManyRequestsException.class, () -> limiter.hit("scope", "1.2.3.4", 3, window));
        assertTrue(blocked.getRetryAfterSeconds() > 0 && blocked.getRetryAfterSeconds() <= 600);

        clock.now += window.toMillis() + 1;
        assertDoesNotThrow(() -> limiter.hit("scope", "1.2.3.4", 3, window));
    }

    @Test
    void clientsAndScopesAreCountedSeparately() {
        RateLimiter limiter = new RateLimiter(new MutableClock());
        Duration window = Duration.ofMinutes(1);
        limiter.hit("a", "x", 1, window);
        assertDoesNotThrow(() -> limiter.hit("a", "y", 1, window));
        assertDoesNotThrow(() -> limiter.hit("b", "x", 1, window));
        assertThrows(TooManyRequestsException.class, () -> limiter.hit("a", "x", 1, window));
    }

    @Test
    void failuresAreCountedWithoutBlockingTheCallThatRecordsThem() {
        RateLimiter limiter = new RateLimiter(new MutableClock());
        Duration window = Duration.ofMinutes(1);
        for (int i = 0; i < 2; i++) {
            limiter.assertNotLimited("fail", "x", 2, window);
            limiter.record("fail", "x", window);
        }
        assertThrows(TooManyRequestsException.class, () -> limiter.assertNotLimited("fail", "x", 2, window));
        assertEquals(1, new TooManyRequestsException(0).getRetryAfterSeconds());
    }
}
