package com.componentlibrary.security;

import com.componentlibrary.exception.PayloadTooLargeException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

import java.time.Duration;

/**
 * Runs before any /api/v1/submissions/** handler and before a request body is read: the caller must be within
 * its rate limit, and a body that is read (create, edit) must declare a bounded size.
 *
 * Budgets are counted per signed-in ACCOUNT (not per address, which shared networks make unfair), and per
 * address for anonymous reads of legacy submissions:
 * <pre>
 *   POST   /api/v1/submissions                   "submit"          (default 5 per hour)
 *   PUT    /api/v1/submissions/{id}, POST ...    "submission-edit" (default 30 per hour)
 *   GET    /api/v1/submissions/{id}[/...]        "status"          (default 30 per 10 minutes)
 * </pre>
 */
@Component
public class SubmissionGuardInterceptor implements HandlerInterceptor {

    private static final String COLLECTION = "/api/v1/submissions";

    private final RateLimiter limiter;
    private final ClientIp clientIp;
    private final long maxBytes;
    private final int submitLimit;
    private final Duration submitWindow;
    private final int statusLimit;
    private final Duration statusWindow;
    private final AuthSettings.Limit editLimit;

    public SubmissionGuardInterceptor(RateLimiter limiter, ClientIp clientIp, AuthSettings settings,
                                      @Value("${app.submissions.max-bytes:1048576}") long maxBytes,
                                      @Value("${app.rate-limit.submit.limit:5}") int submitLimit,
                                      @Value("${app.rate-limit.submit.window-seconds:3600}") long submitWindowSeconds,
                                      @Value("${app.rate-limit.status.limit:30}") int statusLimit,
                                      @Value("${app.rate-limit.status.window-seconds:600}") long statusWindowSeconds) {
        this.limiter = limiter;
        this.clientIp = clientIp;
        this.maxBytes = maxBytes;
        this.submitLimit = submitLimit;
        this.submitWindow = Duration.ofSeconds(submitWindowSeconds);
        this.statusLimit = statusLimit;
        this.statusWindow = Duration.ofSeconds(statusWindowSeconds);
        this.editLimit = settings.submissionEdit();
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        String method = request.getMethod();
        if ("OPTIONS".equalsIgnoreCase(method)) {
            return true;
        }
        String key = rateLimitKey(request);
        if ("POST".equalsIgnoreCase(method) && isCollection(request)) {
            limiter.hit("submit", key, submitLimit, submitWindow);
            requireBoundedBody(request);
        } else if ("PUT".equalsIgnoreCase(method)) {
            limiter.hit("submission-edit", key, editLimit.limit(), editLimit.window());
            requireBoundedBody(request);
        } else if ("POST".equalsIgnoreCase(method)) {
            // resubmit and claim-legacy: no body is read
            limiter.hit("submission-edit", key, editLimit.limit(), editLimit.window());
        } else {
            limiter.hit("status", key, statusLimit, statusWindow);
        }
        return true;
    }

    private void requireBoundedBody(HttpServletRequest request) {
        long length = request.getContentLengthLong();
        if (length < 0 || length > maxBytes) { // -1 = unknown length (chunked): not accepted
            throw new PayloadTooLargeException("A submission must be smaller than " + (maxBytes / 1024) + " KB");
        }
    }

    /** The signed-in account when there is one (the security filter chain already ran), otherwise the address. */
    private String rateLimitKey(HttpServletRequest request) {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.getPrincipal() instanceof AuthUser user) {
            return "user-" + user.id();
        }
        return clientIp.of(request);
    }

    private static boolean isCollection(HttpServletRequest request) {
        String path = request.getRequestURI();
        while (path.length() > 1 && path.endsWith("/")) {
            path = path.substring(0, path.length() - 1);
        }
        return path.endsWith(COLLECTION);
    }
}
