package com.componentlibrary.security;

import com.componentlibrary.exception.NotFoundHiddenException;
import com.componentlibrary.exception.PayloadTooLargeException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

import java.time.Duration;

/**
 * Runs before any /api/v1/submissions/** handler and before a request body is read:
 * the feature must be enabled, the caller must be within its rate limit, and a POST must declare a bounded size.
 */
@Component
public class SubmissionGuardInterceptor implements HandlerInterceptor {

    private final TrackingTokenService tokens;
    private final RateLimiter limiter;
    private final ClientIp clientIp;
    private final long maxBytes;
    private final int submitLimit;
    private final Duration submitWindow;
    private final int statusLimit;
    private final Duration statusWindow;

    public SubmissionGuardInterceptor(TrackingTokenService tokens, RateLimiter limiter, ClientIp clientIp,
                                      @Value("${app.submissions.max-bytes:1048576}") long maxBytes,
                                      @Value("${app.rate-limit.submit.limit:5}") int submitLimit,
                                      @Value("${app.rate-limit.submit.window-seconds:3600}") long submitWindowSeconds,
                                      @Value("${app.rate-limit.status.limit:30}") int statusLimit,
                                      @Value("${app.rate-limit.status.window-seconds:600}") long statusWindowSeconds) {
        this.tokens = tokens;
        this.limiter = limiter;
        this.clientIp = clientIp;
        this.maxBytes = maxBytes;
        this.submitLimit = submitLimit;
        this.submitWindow = Duration.ofSeconds(submitWindowSeconds);
        this.statusLimit = statusLimit;
        this.statusWindow = Duration.ofSeconds(statusWindowSeconds);
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        if ("OPTIONS".equalsIgnoreCase(request.getMethod())) {
            return true;
        }
        if (!tokens.isEnabled()) {
            throw new NotFoundHiddenException();
        }
        String ip = clientIp.of(request);
        if ("POST".equalsIgnoreCase(request.getMethod())) {
            limiter.hit("submit", ip, submitLimit, submitWindow);
            long length = request.getContentLengthLong();
            if (length < 0 || length > maxBytes) { // -1 = unknown length (chunked): not accepted
                throw new PayloadTooLargeException("A submission must be smaller than " + (maxBytes / 1024) + " KB");
            }
        } else {
            limiter.hit("status", ip, statusLimit, statusWindow);
        }
        return true;
    }
}
