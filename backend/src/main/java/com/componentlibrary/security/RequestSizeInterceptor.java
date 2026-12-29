package com.componentlibrary.security;

import com.componentlibrary.exception.PayloadTooLargeException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

import java.util.Locale;

/**
 * Refuses an oversized (or unbounded) request body on the account, dashboard, moderation and administration
 * endpoints BEFORE it is read. Their bodies are a few hundred bytes; without a bound, anyone could make the server
 * buffer an arbitrarily large "login" or "register" request. Submissions and the operator import have their own,
 * larger limits (SubmissionGuardInterceptor, AdminAccessInterceptor).
 *
 * A request that declares no length and is not chunked has no body (logout, resubmit, claim, ...) and passes.
 */
@Component
public class RequestSizeInterceptor implements HandlerInterceptor {

    private final long maxBytes;

    public RequestSizeInterceptor(@Value("${app.request.max-bytes:65536}") long maxBytes) {
        this.maxBytes = maxBytes;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        String method = request.getMethod();
        boolean mayHaveBody = "POST".equalsIgnoreCase(method) || "PUT".equalsIgnoreCase(method)
                || "PATCH".equalsIgnoreCase(method);
        if (!mayHaveBody) {
            return true;
        }
        String transferEncoding = request.getHeader("Transfer-Encoding");
        boolean chunked = transferEncoding != null && transferEncoding.toLowerCase(Locale.ROOT).contains("chunked");
        if (chunked || request.getContentLengthLong() > maxBytes) {
            throw new PayloadTooLargeException("The request body must be smaller than " + (maxBytes / 1024) + " KB");
        }
        return true;
    }
}
