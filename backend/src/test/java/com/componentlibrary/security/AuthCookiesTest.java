package com.componentlibrary.security;

import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.mock.web.MockHttpServletRequest;

import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;

/** The refresh cookie: HttpOnly always, scoped to the auth endpoints, Secure and SameSite as configured. */
class AuthCookiesTest {

    private static AuthCookies cookies(String... keyValues) {
        MockEnvironment env = new MockEnvironment().withProperty("app.auth.jwt-secret", "unit-test-secret-that-is-long-enough-0123456789");
        for (int i = 0; i < keyValues.length; i += 2) {
            env.withProperty(keyValues[i], keyValues[i + 1]);
        }
        return new AuthCookies(new AuthSettings(env));
    }

    @Test
    void theIssuedCookieCannotBeReadByScriptAndOnlyTravelsToTheAuthEndpoints() {
        String header = cookies().issue("token-value", Duration.ofDays(14));

        assertThat(header).startsWith("dl_refresh=token-value;")
                .contains("HttpOnly").contains("Secure").contains("SameSite=Lax")
                .contains("Path=/api/v1/auth").contains("Max-Age=1209600")
                .doesNotContain("Domain=");
    }

    @Test
    void secureAndSameSiteFollowTheConfiguration() {
        String local = cookies("app.auth.cookie.secure", "false").issue("t", Duration.ofMinutes(1));
        assertThat(local).doesNotContain("Secure").contains("HttpOnly").contains("SameSite=Lax");

        String crossSite = cookies("app.auth.cookie.same-site", "None").issue("t", Duration.ofMinutes(1));
        assertThat(crossSite).contains("SameSite=None").contains("Secure").contains("HttpOnly");

        assertThat(cookies("app.auth.cookie.same-site", "strict").issue("t", Duration.ofMinutes(1))).contains("SameSite=Strict");
    }

    @Test
    void aConfiguredDomainIsIncluded() {
        assertThat(cookies("app.auth.cookie.domain", "example.com").issue("t", Duration.ofMinutes(1)))
                .contains("Domain=example.com");
    }

    @Test
    void clearingExpiresTheCookieWithTheSameScope() {
        String header = cookies().clear();

        assertThat(header).startsWith("dl_refresh=;").contains("Max-Age=0").contains("Path=/api/v1/auth")
                .contains("HttpOnly").contains("Secure").contains("SameSite=Lax");
    }

    @Test
    void readFindsOnlyTheRefreshCookie() {
        AuthCookies cookies = cookies();

        MockHttpServletRequest none = new MockHttpServletRequest();
        assertThat(cookies.read(none)).isNull();

        MockHttpServletRequest other = new MockHttpServletRequest();
        other.setCookies(new Cookie("session", "abc"), new Cookie("dl_refresh_x", "abc"));
        assertThat(cookies.read(other)).isNull();

        MockHttpServletRequest empty = new MockHttpServletRequest();
        empty.setCookies(new Cookie("dl_refresh", ""));
        assertThat(cookies.read(empty)).isNull();

        MockHttpServletRequest present = new MockHttpServletRequest();
        present.setCookies(new Cookie("session", "abc"), new Cookie("dl_refresh", "the-token"));
        assertThat(cookies.read(present)).isEqualTo("the-token");
    }
}
