package com.componentlibrary.security;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import java.time.Duration;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Set;

/**
 * Every authentication setting in one place. It is read once at startup and validated, so a mistake stops the
 * application instead of silently weakening it (a missing or short JWT secret, an unsafe cookie combination, a
 * wildcard CORS origin while cookies are in use, a cheap password-hash setting in production).
 */
@Component
public class AuthSettings {

    public static final int MIN_JWT_SECRET_BYTES = 32;
    private static final Logger log = LoggerFactory.getLogger(AuthSettings.class);

    /** At most `limit` events per `window`. */
    public record Limit(int limit, Duration window) {
    }

    private final boolean production;
    private final byte[] jwtSecret;
    private final boolean ephemeralSecret;
    private final Duration accessTokenTtl;
    private final Duration refreshTokenTtl;
    private final Duration verificationTtl;
    private final Duration resetTtl;
    private final int bcryptStrength;
    private final boolean cookieSecure;
    private final String cookieSameSite;
    private final String cookieDomain;
    private final String frontendUrl;
    private final Set<String> allowedOrigins;
    private final String bootstrapAdminEmail;
    private final Limit loginPerAccount;
    private final Limit loginPerIp;
    private final Limit register;
    private final Limit emailActions;
    private final Limit emailPerAddress;
    private final Limit passwordChange;
    private final Limit refresh;
    private final Limit submissionEdit;

    public AuthSettings(Environment env) {
        this.production = env.acceptsProfiles(Profiles.of("prod"));

        String secret = env.getProperty("app.auth.jwt-secret", "");
        if (secret.isBlank()) {
            if (production) {
                throw new IllegalStateException("JWT_SECRET is not set. It is required in production: use a random value of at least "
                        + MIN_JWT_SECRET_BYTES + " characters, for example `openssl rand -base64 48`.");
            }
            byte[] random = new byte[48];
            new SecureRandom().nextBytes(random);
            this.jwtSecret = random;
            this.ephemeralSecret = true;
            log.warn("JWT_SECRET is not set: using a random secret that lasts until this process stops, so everybody is "
                    + "signed out on every restart. Set JWT_SECRET for a stable development setup.");
        } else {
            byte[] bytes = secret.getBytes(StandardCharsets.UTF_8);
            if (bytes.length < MIN_JWT_SECRET_BYTES) {
                throw new IllegalStateException("JWT_SECRET must be at least " + MIN_JWT_SECRET_BYTES
                        + " characters long (use a random value, for example `openssl rand -base64 48`).");
            }
            this.jwtSecret = bytes;
            this.ephemeralSecret = false;
        }

        this.accessTokenTtl = Duration.ofMinutes(positive(env, "app.auth.access-token-minutes", 10));
        this.refreshTokenTtl = Duration.ofDays(positive(env, "app.auth.refresh-token-days", 14));
        this.verificationTtl = Duration.ofHours(positive(env, "app.auth.verification-hours", 24));
        this.resetTtl = Duration.ofMinutes(positive(env, "app.auth.reset-minutes", 60));

        long strength = positive(env, "app.auth.bcrypt-strength", 12);
        if (strength < 4 || strength > 16) {
            throw new IllegalStateException("BCRYPT_STRENGTH must be between 4 and 16.");
        }
        if (production && strength < 10) {
            throw new IllegalStateException("BCRYPT_STRENGTH must be at least 10 in production (the default is 12).");
        }
        this.bcryptStrength = (int) strength;

        this.cookieSecure = env.getProperty("app.auth.cookie.secure", Boolean.class, Boolean.TRUE);
        String sameSite = env.getProperty("app.auth.cookie.same-site", "Lax").trim().toLowerCase(Locale.ROOT);
        this.cookieSameSite = switch (sameSite) {
            case "strict" -> "Strict";
            case "lax" -> "Lax";
            case "none" -> "None";
            default -> throw new IllegalStateException("AUTH_COOKIE_SAMESITE must be Strict, Lax or None.");
        };
        if ("None".equals(cookieSameSite) && !cookieSecure) {
            throw new IllegalStateException("AUTH_COOKIE_SAMESITE=None needs AUTH_COOKIE_SECURE=true (browsers reject it otherwise).");
        }
        if (production && !cookieSecure) {
            log.warn("AUTH_COOKIE_SECURE=false: the refresh cookie is also sent over plain HTTP. Use this ONLY for a local "
                    + "setup without HTTPS, never for a real deployment.");
        }
        this.cookieDomain = env.getProperty("app.auth.cookie.domain", "").trim();

        String url = env.getProperty("app.frontend-url", "http://localhost:5173").trim();
        while (url.endsWith("/")) {
            url = url.substring(0, url.length() - 1);
        }
        try {
            URI uri = URI.create(url);
            String scheme = uri.getScheme();
            if (uri.getHost() == null || scheme == null || !(scheme.equals("http") || scheme.equals("https"))) {
                throw new IllegalStateException("FRONTEND_URL must be an http(s) URL such as https://devlayers.example.com");
            }
        } catch (IllegalArgumentException ex) {
            throw new IllegalStateException("FRONTEND_URL is not a valid URL.", ex);
        }
        if (production && !url.startsWith("https://")) {
            log.warn("FRONTEND_URL is not https: verification and password-reset links will point to a plain-HTTP page.");
        }
        this.frontendUrl = url;

        Set<String> origins = new LinkedHashSet<>();
        for (String origin : env.getProperty("app.cors.allowed-origins", "").split(",")) {
            String trimmed = origin.trim();
            while (trimmed.endsWith("/")) {
                trimmed = trimmed.substring(0, trimmed.length() - 1);
            }
            if (!trimmed.isEmpty()) {
                origins.add(trimmed);
            }
        }
        if (origins.contains("*")) {
            throw new IllegalStateException("CORS_ALLOWED_ORIGINS must list explicit origins: '*' is not allowed because the "
                    + "refresh cookie is sent with credentials.");
        }
        this.allowedOrigins = Set.copyOf(origins);

        this.bootstrapAdminEmail = env.getProperty("app.auth.bootstrap-admin-email", "").trim().toLowerCase(Locale.ROOT);

        this.loginPerAccount = limit(env, "login", 5, 900);
        this.loginPerIp = limit(env, "login-ip", 30, 900);
        this.register = limit(env, "register", 5, 3600);
        this.emailActions = limit(env, "email-actions", 10, 3600);
        this.emailPerAddress = limit(env, "email-per-address", 3, 3600);
        this.passwordChange = limit(env, "password-change", 5, 900);
        this.refresh = limit(env, "refresh", 120, 600);
        this.submissionEdit = limit(env, "submission-edit", 30, 3600);
    }

    private static long positive(Environment env, String key, long fallback) {
        Long value = env.getProperty(key, Long.class, fallback);
        if (value == null || value <= 0) {
            throw new IllegalStateException(key + " must be a positive number.");
        }
        return value;
    }

    private static Limit limit(Environment env, String name, int defaultLimit, long defaultWindowSeconds) {
        long limit = positive(env, "app.rate-limit." + name + ".limit", defaultLimit);
        long window = positive(env, "app.rate-limit." + name + ".window-seconds", defaultWindowSeconds);
        return new Limit((int) Math.min(limit, Integer.MAX_VALUE), Duration.ofSeconds(window));
    }

    public boolean isProduction() { return production; }
    /** The raw signing key. Never log it and never return it from an API. */
    byte[] jwtSecret() { return jwtSecret.clone(); }
    public boolean usesEphemeralSecret() { return ephemeralSecret; }
    public Duration accessTokenTtl() { return accessTokenTtl; }
    public Duration refreshTokenTtl() { return refreshTokenTtl; }
    public Duration verificationTtl() { return verificationTtl; }
    public Duration resetTtl() { return resetTtl; }
    public int bcryptStrength() { return bcryptStrength; }
    public boolean cookieSecure() { return cookieSecure; }
    public String cookieSameSite() { return cookieSameSite; }
    public String cookieDomain() { return cookieDomain; }
    public String frontendUrl() { return frontendUrl; }
    public Set<String> allowedOrigins() { return allowedOrigins; }
    public String bootstrapAdminEmail() { return bootstrapAdminEmail; }
    public Limit loginPerAccount() { return loginPerAccount; }
    public Limit loginPerIp() { return loginPerIp; }
    public Limit register() { return register; }
    public Limit emailActions() { return emailActions; }
    public Limit emailPerAddress() { return emailPerAddress; }
    public Limit passwordChange() { return passwordChange; }
    public Limit refresh() { return refresh; }
    public Limit submissionEdit() { return submissionEdit; }

    public boolean isOriginAllowed(String origin) {
        return origin != null && allowedOrigins.contains(origin);
    }
}
