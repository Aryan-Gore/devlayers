package com.componentlibrary.security;

import com.componentlibrary.exception.NotFoundHiddenException;
import com.componentlibrary.exception.PayloadTooLargeException;
import com.componentlibrary.exception.UnauthorizedException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.regex.Pattern;

/**
 * Guards /api/v1/moderation/** BEFORE any body is read.
 *
 * It is ONE shared secret (MODERATOR_TOKEN) supplied in X-Moderator-Token, not user authentication: every
 * holder of the secret can do everything a moderator can, and actions cannot be attributed to a person.
 * The optional X-Moderator-Name header is an unverified label for the audit trail.
 * With no secret configured the whole area answers 404, exactly like an unknown URL.
 * Repeated wrong tokens from one address are rate limited.
 */
@Component
public class ModeratorAccessInterceptor implements HandlerInterceptor {

    public static final String ACTOR_ATTRIBUTE = "devlayers.moderator.actor";
    private static final Pattern LABEL = Pattern.compile("^[A-Za-z0-9][A-Za-z0-9 ._-]{0,39}$");

    private final String token;
    private final RateLimiter limiter;
    private final ClientIp clientIp;
    private final long maxBytes;
    private final int failureLimit;
    private final Duration failureWindow;

    public ModeratorAccessInterceptor(@Value("${app.moderation.token:}") String token, RateLimiter limiter,
                                      ClientIp clientIp,
                                      @Value("${app.moderation.max-bytes:16384}") long maxBytes,
                                      @Value("${app.rate-limit.moderation-failures.limit:10}") int failureLimit,
                                      @Value("${app.rate-limit.moderation-failures.window-seconds:600}") long failureWindowSeconds) {
        String value = token == null ? "" : token;
        if (!value.isBlank() && value.length() < TrackingTokenService.MIN_SECRET_LENGTH) {
            throw new IllegalStateException("MODERATOR_TOKEN must be at least " + TrackingTokenService.MIN_SECRET_LENGTH
                    + " characters long (use a random value, e.g. `openssl rand -base64 48`).");
        }
        this.token = value;
        this.limiter = limiter;
        this.clientIp = clientIp;
        this.maxBytes = maxBytes;
        this.failureLimit = failureLimit;
        this.failureWindow = Duration.ofSeconds(failureWindowSeconds);
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        if ("OPTIONS".equalsIgnoreCase(request.getMethod())) {
            return true; // CORS preflight carries no credentials
        }
        if (token.isBlank()) {
            throw new NotFoundHiddenException();
        }
        String ip = clientIp.of(request);
        limiter.assertNotLimited("moderation-failures", ip, failureLimit, failureWindow);

        String supplied = request.getHeader("X-Moderator-Token");
        boolean ok = supplied != null && MessageDigest.isEqual(token.getBytes(StandardCharsets.UTF_8),
                supplied.getBytes(StandardCharsets.UTF_8));
        if (!ok) {
            limiter.record("moderation-failures", ip, failureWindow);
            throw new UnauthorizedException("Invalid or missing moderator token");
        }
        if ("POST".equalsIgnoreCase(request.getMethod())) {
            long length = request.getContentLengthLong();
            if (length < 0 || length > maxBytes) {
                throw new PayloadTooLargeException("Request body is too large");
            }
        }
        request.setAttribute(ACTOR_ATTRIBUTE, actorLabel(request.getHeader("X-Moderator-Name")));
        return true;
    }

    static String actorLabel(String name) {
        if (name != null && LABEL.matcher(name.trim()).matches()) {
            return "moderator:" + name.trim();
        }
        return "moderator";
    }
}
