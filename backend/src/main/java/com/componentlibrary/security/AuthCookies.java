package com.componentlibrary.security;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

import java.time.Duration;

/**
 * The refresh-token cookie: HttpOnly (JavaScript cannot read it), Secure and SameSite as configured, and scoped
 * to /api/v1/auth so the browser sends it ONLY to the login/refresh/logout endpoints, never to the catalog or
 * any other API. The value is an opaque random token; it is never returned in a response body.
 */
@Component
public class AuthCookies {

    public static final String REFRESH_COOKIE = "dl_refresh";
    public static final String PATH = "/api/v1/auth";

    private final AuthSettings settings;

    public AuthCookies(AuthSettings settings) {
        this.settings = settings;
    }

    /** The Set-Cookie header value that stores a refresh token. */
    public String issue(String token, Duration maxAge) {
        return build(token, maxAge).toString();
    }

    /** The Set-Cookie header value that removes the cookie. */
    public String clear() {
        return build("", Duration.ZERO).toString();
    }

    /** The refresh token the browser sent, or null. */
    public String read(HttpServletRequest request) {
        Cookie[] cookies = request.getCookies();
        if (cookies == null) {
            return null;
        }
        for (Cookie cookie : cookies) {
            if (REFRESH_COOKIE.equals(cookie.getName()) && cookie.getValue() != null && !cookie.getValue().isEmpty()) {
                return cookie.getValue();
            }
        }
        return null;
    }

    private ResponseCookie build(String value, Duration maxAge) {
        ResponseCookie.ResponseCookieBuilder builder = ResponseCookie.from(REFRESH_COOKIE, value)
                .httpOnly(true)
                .secure(settings.cookieSecure())
                .sameSite(settings.cookieSameSite())
                .path(PATH)
                .maxAge(maxAge);
        if (!settings.cookieDomain().isBlank()) {
            builder.domain(settings.cookieDomain());
        }
        return builder.build();
    }
}
