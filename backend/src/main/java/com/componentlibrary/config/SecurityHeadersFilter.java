package com.componentlibrary.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;

/**
 * Basic hardening headers on every response, including the 401/403 answers produced by the security filter
 * chain (this filter runs before it). Private endpoints (accounts, dashboards, moderation, administration,
 * submissions) are marked no-store so no browser or shared cache keeps personal data; the public catalog keeps
 * its normal caching and ETag behaviour.
 */
public class SecurityHeadersFilter extends OncePerRequestFilter {

    private static final List<String> PUBLIC_PREFIXES = List.of(
            "/api/v1/components", "/api/v1/categories", "/api/v1/stats", "/api/v1/health");

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        response.setHeader("X-Content-Type-Options", "nosniff");
        response.setHeader("Referrer-Policy", "no-referrer");
        response.setHeader("X-Frame-Options", "DENY");
        if (isPrivate(request.getRequestURI())) {
            response.setHeader("Cache-Control", "no-store");
            response.setHeader("Pragma", "no-cache");
        }
        chain.doFilter(request, response);
    }

    private static boolean isPrivate(String path) {
        if (path == null || !path.startsWith("/api/")) {
            return false;
        }
        for (String prefix : PUBLIC_PREFIXES) {
            if (path.equals(prefix) || path.startsWith(prefix + "/")) {
                return false;
            }
        }
        return true;
    }
}
