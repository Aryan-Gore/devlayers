package com.componentlibrary.security;

import com.componentlibrary.exception.ForbiddenException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

/**
 * CSRF protection for the three endpoints that use the refresh COOKIE (login, refresh, logout). Everything else
 * authenticates with an Authorization header, which a cross-site page cannot add, so it needs no CSRF token.
 *
 * Two independent checks, both cheap:
 *  1. the request must carry the custom header X-DevLayers-Client: web. A browser will not send a custom header
 *     cross-origin unless the CORS preflight approves it, and the CORS allow-list only approves our own frontend.
 *  2. if the browser sent an Origin header it must be on the allow-list (CORS_ALLOWED_ORIGINS).
 * On top of that the cookie is SameSite and is only ever sent to /api/v1/auth.
 */
@Component
public class ClientHeaderInterceptor implements HandlerInterceptor {

    public static final String HEADER = "X-DevLayers-Client";
    public static final String VALUE = "web";

    private final AuthSettings settings;

    public ClientHeaderInterceptor(AuthSettings settings) {
        this.settings = settings;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        if ("OPTIONS".equalsIgnoreCase(request.getMethod())) {
            return true; // CORS preflight: no cookie is attached
        }
        if (!VALUE.equals(request.getHeader(HEADER))) {
            throw new ForbiddenException("This request must come from the DevLayers web app.");
        }
        String origin = request.getHeader("Origin");
        if (origin != null && !settings.isOriginAllowed(origin)) {
            throw new ForbiddenException("This request comes from an origin that is not allowed.");
        }
        return true;
    }
}
