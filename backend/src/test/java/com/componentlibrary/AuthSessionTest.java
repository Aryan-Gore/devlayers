package com.componentlibrary;

import com.componentlibrary.entity.AccountStatus;
import com.componentlibrary.entity.User;
import com.componentlibrary.security.OpaqueTokens;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MvcResult;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.fail;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Token lifecycle: rotation, reuse detection, logout, and every way an access token can be wrong. */
class AuthSessionTest extends AccountTestSupport {

    // ------------------------------------------------------------------ refresh token rotation

    @Test
    void refreshRotatesTheCookieAndIssuesANewAccessToken() throws Exception {
        User ada = member("ada");
        Session first = signIn("ada");

        MvcResult refreshed = refreshWith(first.refreshToken()).andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andExpect(jsonPath("$.user.username").value("ada"))
                .andReturn();

        String next = refreshCookie(refreshed);
        assertThat(next).isNotBlank().isNotEqualTo(first.refreshToken());
        assertThat(refreshed.getResponse().getContentAsString()).doesNotContain(next).doesNotContain("refreshToken");
        getAs(AUTH + "/me", read(refreshed).path("accessToken").asText()).andExpect(status().isOk());

        assertThat(refreshTokens.countActiveForUser(ada.getId(), Instant.now())).isEqualTo(1);
        assertThat(refreshTokens.findByTokenHash(OpaqueTokens.sha256(first.refreshToken())).orElseThrow().isRevoked()).isTrue();
    }

    @Test
    void reusingARotatedTokenRightAwayFailsButKeepsTheNewSessionAlive() throws Exception {
        member("ada");
        Session first = signIn("ada");
        String second = refreshCookie(refreshWith(first.refreshToken()).andExpect(status().isOk()).andReturn());

        // two tabs racing with the same cookie: the loser is refused, nobody is signed out ...
        MvcResult lost = refreshWith(first.refreshToken()).andExpect(status().isUnauthorized()).andReturn();
        // ... and the loser must not wipe the shared cookie jar, which already holds the winner's new token
        assertThat(setCookieHeader(lost)).as("Set-Cookie on a lost race").isNull();
        refreshWith(second).andExpect(status().isOk());
        assertThat(audits("REFRESH_TOKEN_REUSE")).isEmpty();
    }

    @Test
    void reusingAnOldTokenLongAfterRotationRevokesEverySessionOfTheAccount() throws Exception {
        User ada = member("ada");
        Session live = signIn("ada");
        String stolen = storeRotatedRefreshToken(ada, Instant.now().plus(Duration.ofDays(1)), Instant.now().minus(Duration.ofHours(1)));

        refreshWith(stolen).andExpect(status().isUnauthorized());

        refreshWith(live.refreshToken()).andExpect(status().isUnauthorized());
        assertThat(refreshTokens.countActiveForUser(ada.getId(), Instant.now())).isZero();
        assertThat(audits("REFRESH_TOKEN_REUSE")).hasSize(1);
        assertThat(audits("REFRESH_TOKEN_REUSE").get(0).getActorUserId()).isEqualTo(ada.getId());
    }

    @Test
    void aTokenEndedByLogoutOrSuspensionIsRefusedWithoutEndingTheOtherSessions() throws Exception {
        User ada = member("ada");
        Session phone = signIn("ada");
        Session laptop = signIn("ada");
        String endedLongAgo = storeRefreshToken(ada, Instant.now().plus(Duration.ofDays(1)), Instant.now().minus(Duration.ofHours(1)));

        // signed out on the phone, then the dead cookie is presented again (a stale tab): refused, cookie cleared ...
        logoutWith(phone.refreshToken()).andExpect(status().isNoContent());
        MvcResult stale = refreshWith(phone.refreshToken()).andExpect(status().isUnauthorized()).andReturn();
        assertThat(setCookieHeader(stale)).contains("Max-Age=0");
        // ... and so is a token that was revoked long ago ...
        refreshWith(endedLongAgo).andExpect(status().isUnauthorized());

        // ... but none of that is mistaken for theft: the laptop is still signed in and nothing was reported
        refreshWith(laptop.refreshToken()).andExpect(status().isOk());
        assertThat(audits("REFRESH_TOKEN_REUSE")).isEmpty();
    }

    @Test
    void anExpiredRefreshTokenIsRefused() throws Exception {
        User ada = member("ada");
        String expired = storeRefreshToken(ada, Instant.now().minusSeconds(60), null);

        refreshWith(expired).andExpect(status().isUnauthorized());
    }

    @Test
    void refreshWithoutAValidCookieIsRefusedAndClearsTheCookie() throws Exception {
        MvcResult none = refreshWith(null).andExpect(status().isUnauthorized()).andReturn();
        assertThat(setCookieHeader(none)).contains("Max-Age=0");

        refreshWith("not-a-valid-token").andExpect(status().isUnauthorized());
        refreshWith("a.b.c").andExpect(status().isUnauthorized());
        refreshWith("A".repeat(43)).andExpect(status().isUnauthorized());   // well formed but unknown
    }

    @Test
    void anAccessTokenIsNotAcceptedAsARefreshCookie() throws Exception {
        member("ada");
        Session session = signIn("ada");

        refreshWith(session.accessToken()).andExpect(status().isUnauthorized());
    }

    @Test
    void refreshNeedsTheClientHeaderAndAnAllowedOriginAndDoesNotConsumeTheTokenWhenRefused() throws Exception {
        member("ada");
        Session session = signIn("ada");
        Cookie cookie = new Cookie(REFRESH_COOKIE, session.refreshToken());

        mvc.perform(post(AUTH + "/refresh").cookie(cookie)).andExpect(status().isForbidden());
        mvc.perform(post(AUTH + "/refresh").header("X-DevLayers-Client", "web").header("Origin", "https://evil.example")
                .cookie(cookie)).andExpect(status().isForbidden());

        refreshWith(session.refreshToken()).andExpect(status().isOk());
    }

    @Test
    void theRefreshedSessionIsRefusedForASuspendedAccountAndItsSessionsAreRevoked() throws Exception {
        User ada = member("ada");
        Session session = signIn("ada");
        User suspended = reload(ada);
        suspended.setAccountStatus(AccountStatus.SUSPENDED);
        users.saveAndFlush(suspended);

        refreshWith(session.refreshToken()).andExpect(status().isUnauthorized());

        assertThat(refreshTokens.countActiveForUser(ada.getId(), Instant.now())).isZero();
    }

    @Test
    void concurrentRefreshesWithTheSameTokenRotateItExactlyOnce() throws Exception {
        member("ada");
        Session session = signIn("ada");
        int callers = 4;
        ExecutorService pool = Executors.newFixedThreadPool(callers);
        CountDownLatch go = new CountDownLatch(1);
        List<Future<Integer>> outcomes = new ArrayList<>();
        try {
            for (int i = 0; i < callers; i++) {
                outcomes.add(pool.submit(() -> {
                    go.await();
                    return refreshWith(session.refreshToken()).andReturn().getResponse().getStatus();
                }));
            }
            go.countDown();
            int accepted = 0;
            int refused = 0;
            for (Future<Integer> outcome : outcomes) {
                int code = outcome.get(60, TimeUnit.SECONDS);
                if (code == 200) {
                    accepted++;
                } else if (code == 401) {
                    refused++;
                } else {
                    fail("a concurrent refresh answered " + code + " (expected 200 or 401)");
                }
            }
            assertThat(accepted).as("refreshes that succeeded").isEqualTo(1);
            assertThat(refused).as("refreshes that were refused").isEqualTo(callers - 1);
        } finally {
            pool.shutdownNow();
        }
    }

    // ------------------------------------------------------------------ logout

    @Test
    void logoutRevokesTheSessionAndClearsTheCookie() throws Exception {
        member("ada");
        Session session = signIn("ada");

        MvcResult out = logoutWith(session.refreshToken()).andExpect(status().isNoContent()).andReturn();

        assertThat(setCookieHeader(out)).contains("Max-Age=0").contains("HttpOnly").contains("Path=/api/v1/auth");
        refreshWith(session.refreshToken()).andExpect(status().isUnauthorized());
        assertThat(refreshTokens.findAll()).allSatisfy(token -> assertThat(token.isRevoked()).isTrue());
    }

    @Test
    void logoutWithoutACookieStillSucceeds() throws Exception {
        MvcResult out = logoutWith(null).andExpect(status().isNoContent()).andReturn();

        assertThat(setCookieHeader(out)).contains("Max-Age=0");
        logoutWith("garbage").andExpect(status().isNoContent());
    }

    @Test
    void logoutNeedsTheClientHeader() throws Exception {
        member("ada");
        Session session = signIn("ada");

        mvc.perform(post(AUTH + "/logout").cookie(new Cookie(REFRESH_COOKIE, session.refreshToken())))
                .andExpect(status().isForbidden());
        refreshWith(session.refreshToken()).andExpect(status().isOk());   // still valid: the forged logout did nothing
    }

    @Test
    void logoutEverywhereEndsEverySessionOfTheAccountOnly() throws Exception {
        member("ada");
        member("bob");
        Session phone = signIn("ada");
        Session laptop = signIn("ada");
        Session other = signIn("bob");

        postAs(AUTH + "/logout-all", laptop.accessToken(), null).andExpect(status().isNoContent());

        refreshWith(phone.refreshToken()).andExpect(status().isUnauthorized());
        refreshWith(laptop.refreshToken()).andExpect(status().isUnauthorized());
        refreshWith(other.refreshToken()).andExpect(status().isOk());
        assertThat(audits("LOGOUT_ALL")).hasSize(1);
        postAs(AUTH + "/logout-all", null, null).andExpect(status().isUnauthorized());
    }

    // ------------------------------------------------------------------ access tokens

    @Test
    void anExpiredAccessTokenIsRefused() throws Exception {
        User ada = member("ada");
        String expired = jwtService.issue(ada, Instant.now().minus(Duration.ofHours(1))).value();

        getAs(AUTH + "/me", expired).andExpect(status().isUnauthorized());
        getAs(AUTH + "/me", tokenFor(ada)).andExpect(status().isOk());
    }

    @Test
    void aTokenWithATamperedPayloadIsRefused() throws Exception {
        User ada = member("ada");
        User bob = member("bob");
        String token = tokenFor(ada);

        getAs(AUTH + "/me", TestJwts.withSwappedSubject(token, bob.getId())).andExpect(status().isUnauthorized());
        getAs(AUTH + "/me", token).andExpect(status().isOk()).andExpect(jsonPath("$.username").value("ada"));
    }

    @Test
    void aTokenSignedWithAnotherKeyIsRefused() throws Exception {
        User ada = member("ada");
        String foreign = TestJwts.signed("another-secret-0123456789-abcdefghijklmnopqrstuvwxyz", ada.getId(), Map.of());

        getAs(AUTH + "/me", foreign).andExpect(status().isUnauthorized());
    }

    @Test
    void anUnsignedTokenIsRefused() throws Exception {
        User ada = member("ada");

        getAs(AUTH + "/me", TestJwts.unsigned(ada.getId())).andExpect(status().isUnauthorized());
    }

    @Test
    void aTokenForADeletedAccountIsRefused() throws Exception {
        User ada = member("ada");
        String token = tokenFor(ada);
        getAs(AUTH + "/me", token).andExpect(status().isOk());

        users.deleteById(ada.getId());

        getAs(AUTH + "/me", token).andExpect(status().isUnauthorized());
    }

    @Test
    void aForgedRoleClaimInAProperlySignedTokenChangesNothing() throws Exception {
        User ada = member("ada");
        String forged = TestJwts.signed(TestJwts.TEST_SECRET, ada.getId(),
                Map.of("role", "ADMIN", "roles", List.of("ROLE_ADMIN"), "scope", "admin"));

        getAs(AUTH + "/me", forged).andExpect(status().isOk()).andExpect(jsonPath("$.role").value("USER"));
        getAs(API + "/admin/statistics", forged).andExpect(status().isForbidden());
        getAs(API + "/moderation/submissions", forged).andExpect(status().isForbidden());
    }

    @Test
    void anAuthorizationHeaderThatIsNotABearerTokenIsRefused() throws Exception {
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(AUTH + "/me")
                        .header("Authorization", "Basic YWRhOnBhc3N3b3Jk"))
                .andExpect(status().isUnauthorized());
    }
}
