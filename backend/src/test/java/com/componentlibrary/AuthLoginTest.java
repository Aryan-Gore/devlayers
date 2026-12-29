package com.componentlibrary;

import com.componentlibrary.entity.AccountStatus;
import com.componentlibrary.entity.Role;
import com.componentlibrary.entity.User;
import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MvcResult;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Sign-in: what a good login returns, and that every failure looks the same from the outside. */
class AuthLoginTest extends AccountTestSupport {

    @Test
    void signingInWithTheEmailReturnsAnAccessTokenAndTheAccount() throws Exception {
        User ada = member("ada");

        loginAs("ada@example.test", PASSWORD).andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andExpect(jsonPath("$.tokenType").value("Bearer"))
                .andExpect(jsonPath("$.expiresIn").value(600))
                .andExpect(jsonPath("$.user.id").value(ada.getId()))
                .andExpect(jsonPath("$.user.username").value("ada"))
                .andExpect(jsonPath("$.user.role").value("USER"))
                .andExpect(jsonPath("$.user.emailVerified").value(true))
                .andExpect(header().string("Cache-Control", containsString("no-store")));
    }

    @Test
    void signingInWithTheUsernameWorksAndIgnoresCase() throws Exception {
        member("ada");

        loginAs("ada", PASSWORD).andExpect(status().isOk());
        loginAs("  ADA ", PASSWORD).andExpect(status().isOk());
        loginAs("ADA@Example.TEST", PASSWORD).andExpect(status().isOk());
    }

    @Test
    void theRefreshTokenIsNeverInTheResponseBody() throws Exception {
        member("ada");

        MvcResult result = loginAs("ada", PASSWORD).andExpect(status().isOk()).andReturn();
        String refresh = refreshCookie(result);

        assertThat(refresh).isNotBlank();
        assertThat(result.getResponse().getContentAsString()).doesNotContain(refresh).doesNotContain("refresh");
    }

    @Test
    void theRefreshCookieIsHttpOnlyScopedToTheAuthPathAndSameSite() throws Exception {
        member("ada");

        MvcResult result = loginAs("ada", PASSWORD).andExpect(status().isOk()).andReturn();
        String cookie = setCookieHeader(result);

        assertThat(cookie).contains("HttpOnly").contains("Path=/api/v1/auth").contains("SameSite=Lax");
        assertThat(cookie).containsPattern("Max-Age=[1-9][0-9]+");
        assertThat(cookie).doesNotContain("Domain=");
    }

    @Test
    void theAccessTokenCarriesNoRoleOrEmailClaim() throws Exception {
        User moderator = moderator("mia");

        Session session = signIn("mia");
        JsonNode claims = TestJwts.claimsOf(session.accessToken());

        assertThat(claims.path("sub").asText()).isEqualTo(String.valueOf(moderator.getId()));
        assertThat(claims.path("iss").asText()).isEqualTo("devlayers");
        assertThat(claims.has("jti")).isTrue();
        assertThat(claims.path("exp").asLong()).isGreaterThan(claims.path("iat").asLong());
        assertThat(claims.fieldNames()).toIterable()
                .doesNotContain("role", "roles", "scope", "scp", "authorities", "email", "username", "name");
    }

    @Test
    void aWrongPasswordAndAnUnknownAccountLookIdentical() throws Exception {
        member("ada");

        MvcResult wrongPassword = loginAs("ada", "Wrong-horse-42").andExpect(status().isUnauthorized()).andReturn();
        MvcResult unknownUser = loginAs("nobody", "Wrong-horse-42").andExpect(status().isUnauthorized()).andReturn();
        MvcResult unknownEmail = loginAs("nobody@example.test", PASSWORD).andExpect(status().isUnauthorized()).andReturn();

        String expected = read(wrongPassword).path("message").asText();
        assertThat(expected).isEqualTo("Invalid email/username or password.");
        assertThat(read(unknownUser).path("message").asText()).isEqualTo(expected);
        assertThat(read(unknownEmail).path("message").asText()).isEqualTo(expected);
        assertThat(setCookieHeader(wrongPassword)).isNull();
        assertThat(setCookieHeader(unknownUser)).isNull();
    }

    @Test
    void aSuspendedAccountIsRefusedOnlyAfterTheCorrectPassword() throws Exception {
        createUser("sam", Role.USER, true, AccountStatus.SUSPENDED);

        // the wrong password must not reveal that the account is suspended
        loginAs("sam", "Wrong-horse-42").andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value("Invalid email/username or password."));
        // the right one is told why it cannot continue, and gets neither a token nor a cookie
        MvcResult refused = loginAs("sam", PASSWORD).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.accessToken").doesNotExist()).andReturn();
        assertThat(setCookieHeader(refused)).isNull();
        assertThat(refreshTokens.count()).isZero();
    }

    @Test
    void anUnverifiedAccountCanSignInButIsMarkedUnverified() throws Exception {
        createUser("una", Role.USER, false);

        loginAs("una", PASSWORD).andExpect(status().isOk())
                .andExpect(jsonPath("$.user.emailVerified").value(false));
    }

    @Test
    void signingInRecordsTheLastLoginTimeAndStoresOnlyAHashOfTheRefreshToken() throws Exception {
        User ada = member("ada");
        assertThat(ada.getLastLoginAt()).isNull();

        Session session = signIn("ada");

        assertThat(reload(ada).getLastLoginAt()).isNotNull();
        assertThat(refreshTokens.findAll()).hasSize(1)
                .allSatisfy(token -> assertThat(token.getTokenHash()).hasSize(64).isNotEqualTo(session.refreshToken()));
    }

    @Test
    void failedSignInsAreAuditedWithoutAnyPassword() throws Exception {
        member("ada");

        loginAs("ada", "Wrong-horse-42").andExpect(status().isUnauthorized());

        assertThat(audits("LOGIN_FAILED")).hasSize(1);
        assertThat(auditLogs.findAll()).allSatisfy(entry -> {
            assertThat(String.valueOf(entry.getDetails())).doesNotContain("Wrong-horse-42").doesNotContain(PASSWORD);
        });
    }

    @Test
    void blankCredentialsAreRefusedBeforeAnyLookup() throws Exception {
        member("ada");

        loginAs("", PASSWORD).andExpect(status().isBadRequest());
        loginAs("ada", "").andExpect(status().isBadRequest());
        mvc.perform(webClient(post(AUTH + "/login")).contentType("application/json").content("{}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void anOverlongPasswordIsRefusedAsInvalidWithoutHashingIt() throws Exception {
        member("ada");

        loginAs("ada", "x".repeat(5000)).andExpect(status().isUnauthorized());
    }

    @Test
    void loginNeedsTheClientHeaderAndAnAllowedOrigin() throws Exception {
        member("ada");
        String body = json.writeValueAsString(Map.of("identifier", "ada", "password", PASSWORD));

        mvc.perform(post(AUTH + "/login").header("Origin", ORIGIN).contentType("application/json").content(body))
                .andExpect(status().isForbidden());
        mvc.perform(post(AUTH + "/login").header("X-DevLayers-Client", "web").header("Origin", "https://evil.example")
                        .contentType("application/json").content(body))
                .andExpect(status().isForbidden());
        // a non-browser client (curl, tests) sends no Origin at all: allowed as long as the header is there
        mvc.perform(post(AUTH + "/login").header("X-DevLayers-Client", "web")
                        .contentType("application/json").content(body))
                .andExpect(status().isOk());
        assertThat(refreshTokens.count()).isEqualTo(1);
    }

    @Test
    void meReturnsTheSignedInAccountAndNeverTheHash() throws Exception {
        User ada = member("ada");
        Session session = signIn("ada");

        MvcResult me = getAs(AUTH + "/me", session.accessToken()).andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("ada"))
                .andExpect(jsonPath("$.email").value("ada@example.test"))
                .andExpect(jsonPath("$.passwordHash").doesNotExist())
                .andExpect(jsonPath("$.password").doesNotExist())
                .andReturn();
        assertThat(me.getResponse().getContentAsString()).doesNotContain(ada.getPasswordHash());
        assertThat(session.body().toString()).doesNotContain(ada.getPasswordHash());
    }

    @Test
    void meNeedsASignedInAccount() throws Exception {
        getAs(AUTH + "/me", null).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(header().string("WWW-Authenticate", "Bearer"));
        getAs(AUTH + "/me", "not-a-token").andExpect(status().isUnauthorized());
    }

    @Test
    void errorBodiesNeverEchoTheSubmittedCredentials() throws Exception {
        member("ada");

        MvcResult result = loginAs("ada", "Wrong-horse-42").andExpect(status().isUnauthorized()).andReturn();
        assertThat(result.getResponse().getContentAsString()).doesNotContain("Wrong-horse-42").doesNotContain("at com.componentlibrary");
    }
}
