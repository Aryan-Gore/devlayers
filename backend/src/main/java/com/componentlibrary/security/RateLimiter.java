package com.componentlibrary.security;

import com.componentlibrary.exception.TooManyRequestsException;
import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;

/**
 * Fixed-window counters kept in memory (bounded, self-expiring). It protects ONE running instance; with several
 * instances behind a load balancer each keeps its own counts, so the same limits must also be enforced at the
 * deployment layer (reverse proxy / gateway). See the README.
 */
@Component
public class RateLimiter {

    private static final class Counter {
        private long windowStart;
        private int count;
    }

    private final Cache<String, Counter> counters = Caffeine.newBuilder()
            .maximumSize(100_000)
            .expireAfterWrite(Duration.ofHours(2))
            .build();
    private final Clock clock;

    @Autowired
    public RateLimiter() {
        this(Clock.systemUTC());
    }

    public RateLimiter(Clock clock) {
        this.clock = clock;
    }

    /** Counts one hit and throws TooManyRequestsException when the window's budget is exhausted. */
    public void hit(String scope, String key, int limit, Duration window) {
        long retry = tryHit(scope + "|" + key, limit, window, true);
        if (retry > 0) {
            throw new TooManyRequestsException(retry);
        }
    }

    /** Throws if the budget is already exhausted, WITHOUT counting this call (used to block repeated failures). */
    public void assertNotLimited(String scope, String key, int limit, Duration window) {
        long retry = tryHit(scope + "|" + key, limit, window, false);
        if (retry > 0) {
            throw new TooManyRequestsException(retry);
        }
    }

    /** Counts a hit without ever throwing (used to record a failure). */
    public void record(String scope, String key, Duration window) {
        tryHit(scope + "|" + key, Integer.MAX_VALUE, window, true);
    }

    /** @return 0 when allowed, otherwise the seconds until the window resets. */
    private long tryHit(String cacheKey, int limit, Duration window, boolean count) {
        long now = clock.millis();
        long windowMs = window.toMillis();
        Counter counter = counters.get(cacheKey, ignored -> new Counter());
        synchronized (counter) {
            if (now - counter.windowStart >= windowMs) {
                counter.windowStart = now;
                counter.count = 0;
            }
            if (counter.count >= limit) {
                return Math.max(1, (counter.windowStart + windowMs - now + 999) / 1000);
            }
            if (count) {
                counter.count++;
            }
            return 0;
        }
    }
}
