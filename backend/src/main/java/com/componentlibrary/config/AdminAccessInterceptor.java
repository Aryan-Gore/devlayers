package com.componentlibrary.config;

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

/**
 * Guards /api/v1/admin/** BEFORE any request body is read.
 *
 * This is a single shared secret (ADMIN_IMPORT_TOKEN), not user authentication. With no token configured
 * the whole admin area answers 404, exactly like an unknown URL.
 */
@Component
public class AdminAccessInterceptor implements HandlerInterceptor {

    private final String token;
    private final long maxBytes;

    public AdminAccessInterceptor(@Value("${app.admin.import-token:}") String token,
                                  @Value("${app.admin.max-import-bytes:2097152}") long maxBytes) {
        this.token = token == null ? "" : token;
        this.maxBytes = maxBytes;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        if ("OPTIONS".equalsIgnoreCase(request.getMethod())) {
            return true; // CORS preflight carries no credentials
        }
        if (token.isBlank()) {
            throw new NotFoundHiddenException();
        }
        String supplied = request.getHeader("X-Admin-Token");
        if (supplied == null || !MessageDigest.isEqual(token.getBytes(StandardCharsets.UTF_8),
                supplied.getBytes(StandardCharsets.UTF_8))) {
            throw new UnauthorizedException("Invalid or missing admin token");
        }
        long length = request.getContentLengthLong();
        if (length < 0 || length > maxBytes) {   // -1 = unknown length (chunked): not accepted here
            throw new PayloadTooLargeException("Import file is larger than " + (maxBytes / 1024) + " KB");
        }
        return true;
    }
}
