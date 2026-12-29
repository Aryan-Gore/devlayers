package com.componentlibrary.security;

import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Startup validation: a mistake in the configuration must stop the application instead of weakening it. */
class AuthSettingsTest {

    private static final String SECRET = "unit-test-secret-that-is-long-enough-0123456789";

    private static MockEnvironment env() {
        return new MockEnvironment().withProperty("app.auth.jwt-secret", SECRET);
    }

    private static MockEnvironment production() {
        MockEnvironment env = env();
        env.setActiveProfiles("prod");
        return env;
    }

    @Test
    void theDefaultsAreTheDocumentedOnes() {
        AuthSettings settings = new AuthSettings(env());

        assertThat(settings.isProduction()).isFalse();
        assertThat(settings.usesEphemeralSecret()).isFalse();
        assertThat(settings.accessTokenTtl()).isEqualTo(Duration.ofMinutes(10));
        assertThat(settings.refreshTokenTtl()).isEqualTo(Duration.ofDays(14));
        assertThat(settings.verificationTtl()).isEqualTo(Duration.ofHours(24));
        assertThat(settings.resetTtl()).isEqualTo(Duration.ofMinutes(60));
        assertThat(settings.bcryptStrength()).isEqualTo(12);
        assertThat(settings.cookieSecure()).isTrue();
        assertThat(settings.cookieSameSite()).isEqualTo("Lax");
        assertThat(settings.cookieDomain()).isEmpty();
        assertThat(settings.frontendUrl()).isEqualTo("http://localhost:5173");
        assertThat(settings.allowedOrigins()).isEmpty();
        assertThat(settings.bootstrapAdminEmail()).isEmpty();
        assertThat(settings.loginPerAccount()).isEqualTo(new AuthSettings.Limit(5, Duration.ofMinutes(15)));
        assertThat(settings.loginPerIp()).isEqualTo(new AuthSettings.Limit(30, Duration.ofMinutes(15)));
        assertThat(settings.register()).isEqualTo(new AuthSettings.Limit(5, Duration.ofHours(1)));
        assertThat(settings.emailActions()).isEqualTo(new AuthSettings.Limit(10, Duration.ofHours(1)));
        assertThat(settings.emailPerAddress()).isEqualTo(new AuthSettings.Limit(3, Duration.ofHours(1)));
        assertThat(settings.passwordChange()).isEqualTo(new AuthSettings.Limit(5, Duration.ofMinutes(15)));
        assertThat(settings.refresh()).isEqualTo(new AuthSettings.Limit(120, Duration.ofMinutes(10)));
        assertThat(settings.submissionEdit()).isEqualTo(new AuthSettings.Limit(30, Duration.ofHours(1)));
    }

    // ------------------------------------------------------------------ the signing secret

    @Test
    void withoutASecretDevelopmentGetsARandomOneThatDiffersEveryTime() {
        MockEnvironment none = new MockEnvironment();

        AuthSettings first = new AuthSettings(none);
        AuthSettings second = new AuthSettings(none);

        assertThat(first.usesEphemeralSecret()).isTrue();
        assertThat(first.jwtSecret()).hasSize(48);
        assertThat(first.jwtSecret()).isNotEqualTo(second.jwtSecret());
    }

    @Test
    void withoutASecretProductionDoesNotStart() {
        MockEnvironment env = new MockEnvironment();
        env.setActiveProfiles("prod");

        assertThatThrownBy(() -> new AuthSettings(env)).isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("JWT_SECRET is not set");
        assertThatThrownBy(() -> new AuthSettings(env.withProperty("app.auth.jwt-secret", "   ")))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("JWT_SECRET is not set");
    }

    @Test
    void aShortSecretIsRefusedInEveryProfile() {
        assertThatThrownBy(() -> new AuthSettings(new MockEnvironment().withProperty("app.auth.jwt-secret", "x".repeat(31))))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("at least 32");
        assertThat(new AuthSettings(new MockEnvironment().withProperty("app.auth.jwt-secret", "x".repeat(32))).jwtSecret())
                .hasSize(32);
    }

    @Test
    void theSecretIsNotAvailableThroughAnyPublicAccessor() {
        // jwtSecret() is package-private on purpose; this documents it so nobody widens it casually
        assertThat(java.lang.reflect.Modifier.isPublic(
                org.springframework.util.ReflectionUtils.findMethod(AuthSettings.class, "jwtSecret").getModifiers())).isFalse();
    }

    // ------------------------------------------------------------------ password hashing

    @Test
    void theHashingCostIsBoundedAndProductionNeedsARealOne() {
        assertThat(new AuthSettings(env().withProperty("app.auth.bcrypt-strength", "4")).bcryptStrength()).isEqualTo(4);
        assertThat(new AuthSettings(env().withProperty("app.auth.bcrypt-strength", "16")).bcryptStrength()).isEqualTo(16);
        for (String bad : new String[]{"3", "17", "0", "-1"}) {
            assertThatThrownBy(() -> new AuthSettings(env().withProperty("app.auth.bcrypt-strength", bad)))
                    .isInstanceOf(IllegalStateException.class);
        }
        assertThatThrownBy(() -> new AuthSettings(production().withProperty("app.auth.bcrypt-strength", "9")))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("at least 10 in production");
        assertThat(new AuthSettings(production().withProperty("app.auth.bcrypt-strength", "10")).bcryptStrength()).isEqualTo(10);
    }

    // ------------------------------------------------------------------ cookie

    @Test
    void sameSiteIsNormalizedAndCheckedAgainstTheSecureFlag() {
        assertThat(new AuthSettings(env().withProperty("app.auth.cookie.same-site", "STRICT")).cookieSameSite()).isEqualTo("Strict");
        assertThat(new AuthSettings(env().withProperty("app.auth.cookie.same-site", " lax ")).cookieSameSite()).isEqualTo("Lax");
        assertThat(new AuthSettings(env().withProperty("app.auth.cookie.same-site", "none")).cookieSameSite()).isEqualTo("None");

        assertThatThrownBy(() -> new AuthSettings(env().withProperty("app.auth.cookie.same-site", "bogus")))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("Strict, Lax or None");
        assertThatThrownBy(() -> new AuthSettings(env().withProperty("app.auth.cookie.same-site", "None")
                .withProperty("app.auth.cookie.secure", "false")))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("AUTH_COOKIE_SECURE=true");
    }

    @Test
    void theCookieIsSecureUnlessSwitchedOffExplicitly() {
        assertThat(new AuthSettings(env()).cookieSecure()).isTrue();
        assertThat(new AuthSettings(env().withProperty("app.auth.cookie.secure", "false")).cookieSecure()).isFalse();
        assertThat(new AuthSettings(production()).cookieSecure()).isTrue();
    }

    // ------------------------------------------------------------------ addresses

    @Test
    void theFrontendUrlIsCheckedAndLosesTrailingSlashes() {
        assertThat(new AuthSettings(env().withProperty("app.frontend-url", "https://devlayers.example.com///")).frontendUrl())
                .isEqualTo("https://devlayers.example.com");
        for (String bad : new String[]{"ftp://devlayers.example.com", "localhost:5173", "not a url", "javascript:alert(1)", "//x.example"}) {
            assertThatThrownBy(() -> new AuthSettings(env().withProperty("app.frontend-url", bad)))
                    .as(bad).isInstanceOf(IllegalStateException.class).hasMessageContaining("FRONTEND_URL");
        }
    }

    @Test
    void allowedOriginsAreTidiedAndAWildcardIsRefused() {
        AuthSettings settings = new AuthSettings(env().withProperty("app.cors.allowed-origins",
                " http://a.example/ , https://b.example ,, "));

        assertThat(settings.allowedOrigins()).containsExactlyInAnyOrder("http://a.example", "https://b.example");
        assertThat(settings.isOriginAllowed("http://a.example")).isTrue();
        assertThat(settings.isOriginAllowed("https://b.example")).isTrue();
        assertThat(settings.isOriginAllowed("http://a.example/")).isFalse();   // browsers never send a trailing slash
        assertThat(settings.isOriginAllowed("http://evil.example")).isFalse();
        assertThat(settings.isOriginAllowed("https://a.example")).isFalse();   // scheme matters
        assertThat(settings.isOriginAllowed(null)).isFalse();

        assertThatThrownBy(() -> new AuthSettings(env().withProperty("app.cors.allowed-origins", "https://a.example,*")))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("'*' is not allowed");
    }

    @Test
    void theBootstrapAddressIsNormalized() {
        assertThat(new AuthSettings(env().withProperty("app.auth.bootstrap-admin-email", "  Owner@Example.COM ")).bootstrapAdminEmail())
                .isEqualTo("owner@example.com");
    }

    // ------------------------------------------------------------------ numbers

    @Test
    void limitsAndLifetimesCanBeTunedButMustBePositive() {
        AuthSettings tuned = new AuthSettings(env().withProperty("app.rate-limit.login.limit", "2")
                .withProperty("app.rate-limit.login.window-seconds", "60")
                .withProperty("app.auth.access-token-minutes", "5")
                .withProperty("app.auth.refresh-token-days", "30"));

        assertThat(tuned.loginPerAccount()).isEqualTo(new AuthSettings.Limit(2, Duration.ofSeconds(60)));
        assertThat(tuned.accessTokenTtl()).isEqualTo(Duration.ofMinutes(5));
        assertThat(tuned.refreshTokenTtl()).isEqualTo(Duration.ofDays(30));

        for (String key : new String[]{"app.rate-limit.login.limit", "app.rate-limit.register.window-seconds",
                "app.auth.access-token-minutes", "app.auth.refresh-token-days", "app.auth.verification-hours",
                "app.auth.reset-minutes"}) {
            for (String bad : new String[]{"0", "-5"}) {
                assertThatThrownBy(() -> new AuthSettings(env().withProperty(key, bad)))
                        .as(key + "=" + bad).isInstanceOf(IllegalStateException.class).hasMessageContaining("positive");
            }
        }
    }
}
