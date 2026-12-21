package com.componentlibrary.security;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Finds the address used as the rate-limit key. By default only the socket address is trusted.
 * X-Forwarded-For can be forged by any client, so it is used ONLY when app.rate-limit.trust-forwarded-for=true
 * (set it when a reverse proxy you control always overwrites the header); then the right-most entry, the one
 * that proxy appended, is taken.
 */
@Component
public class ClientIp {

    private final boolean trustForwardedFor;

    public ClientIp(@Value("${app.rate-limit.trust-forwarded-for:false}") boolean trustForwardedFor) {
        this.trustForwardedFor = trustForwardedFor;
    }

    public String of(HttpServletRequest request) {
        if (trustForwardedFor) {
            String forwarded = request.getHeader("X-Forwarded-For");
            if (forwarded != null && !forwarded.isBlank()) {
                String[] parts = forwarded.split(",");
                String last = parts[parts.length - 1].trim();
                if (!last.isEmpty() && last.length() <= 64) {
                    return last;
                }
            }
        }
        return request.getRemoteAddr();
    }
}
