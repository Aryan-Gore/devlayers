package com.componentlibrary;

import com.componentlibrary.entity.Role;
import com.componentlibrary.entity.User;
import com.fasterxml.jackson.databind.JsonNode;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Tight limits so the 429 paths can be reached. The counters live in memory for the whole Spring context and have no
 * reset, so every test uses its own client address (X-Forwarded-For is honoured here only because the property below
 * switches it on) and its own accounts: no test can use up another test's budget.
 */
@SpringBootTest(properties = {
        "app.rate-limit.trust-forwarded-for=true",
        "app.rate-limit.submit.limit=2",
        "app.rate-limit.status.limit=3",
        "app.rate-limit.submission-edit.limit=2",
        "app.rate-limit.login.limit=3",
        "app.rate-limit.login-ip.limit=5",
        "app.rate-limit.register.limit=2",
        "app.rate-limit.email-actions.limit=2",
        "app.rate-limit.email-per-address.limit=1",
        "app.rate-limit.password-change.limit=2",
        "app.rate-limit.refresh.limit=2"})
class RateLimitApiTest extends SubmissionSupport {

    // ------------------------------------------------------------------ helpers

    private MockHttpServletRequestBuilder jsonPost(String path, String address, Object body) throws Exception {
        return post(path).header("X-Forwarded-For", address).contentType(MediaType.APPLICATION_JSON)
                .content(body instanceof String text ? text : json.writeValueAsString(body));
    }

    private ResultActions loginFrom(String address, String identifier, String password) throws Exception {
        return mvc.perform(webClient(jsonPost(AUTH + "/login", address,
                Map.of("identifier", identifier, "password", password))));
    }

    private ResultActions registerFrom(String address, String username) throws Exception {
        return mvc.perform(jsonPost(AUTH + "/register", address, Map.of(
                "fullName", "Rate Limited", "username", username, "email", username + "@example.test",
                "password", PASSWORD, "confirmPassword", PASSWORD, "acceptTerms", true)));
    }

    private ResultActions forgotFrom(String address, String email) throws Exception {
        return mvc.perform(jsonPost(AUTH + "/forgot-password", address, Map.of("email", email)));
    }

    private ResultActions refreshFrom(String address, String refreshToken) throws Exception {
        MockHttpServletRequestBuilder request = webClient(post(AUTH + "/refresh")).header("X-Forwarded-For", address);
        if (refreshToken != null) {
            request.cookie(new Cookie(REFRESH_COOKIE, refreshToken));
        }
        return mvc.perform(request);
    }

    private ResultActions changePassword(String accessToken, String current, String next) throws Exception {
        return postAs(AUTH + "/change-password", accessToken,
                Map.of("currentPassword", current, "newPassword", next, "confirmPassword", next));
    }

    // ------------------------------------------------------------------ submissions

    @Test
    void submissionsAreRateLimitedPerAccountNotPerAddress() throws Exception {
        String annToken = tokenFor(member("rl-ann"));
        String benToken = tokenFor(member("rl-ben"));

        submitOk(annToken, submission("rl-one"));
        submitOk(annToken, submission("rl-two"));
        submit(annToken, submission("rl-three")).andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"));
        assertThat(submissionRepository.count()).isEqualTo(2);

        // another account has its own budget, even from the very same address
        submit(benToken, submission("rl-four")).andExpect(status().isCreated());
    }

    @Test
    void editsAreRateLimitedPerAccount() throws Exception {
        String annToken = tokenFor(member("rl-edit"));
        String id = idOf(submitOk(annToken, submission("rl-edit-me")));

        putAs(SUBMISSIONS + "/" + id, annToken, submission("rl-edit-me")).andExpect(status().isOk());
        putAs(SUBMISSIONS + "/" + id, annToken, submission("rl-edit-me")).andExpect(status().isOk());
        putAs(SUBMISSIONS + "/" + id, annToken, submission("rl-edit-me")).andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"));
    }

    @Test
    void legacyStatusLookupsAreRateLimitedSoTokensCannotBeGuessed() throws Exception {
        String wrong = "dlt_" + "B".repeat(43);
        String id = "00000000-0000-0000-0000-000000000000";
        String address = "10.9.0.1";
        for (int i = 0; i < 3; i++) {
            mvc.perform(get(SUBMISSIONS + "/" + id + "/status").header("X-Tracking-Token", wrong)
                            .header("X-Forwarded-For", address))
                    .andExpect(status().isNotFound());
        }
        mvc.perform(get(SUBMISSIONS + "/" + id + "/status").header("X-Tracking-Token", wrong)
                        .header("X-Forwarded-For", address))
                .andExpect(status().isTooManyRequests()).andExpect(header().exists("Retry-After"));
    }

    // ------------------------------------------------------------------ sign-in

    @Test
    void failedSignInsAreLimitedPerAccountAndAddress() throws Exception {
        createUser("rl-limited", Role.USER, true);
        String address = "10.9.0.2";

        for (int i = 0; i < 3; i++) {
            loginFrom(address, "rl-limited", "Wrong-password-" + i).andExpect(status().isUnauthorized());
        }
        // The budget for this account from this address is used up: even the right password has to wait.
        loginFrom(address, "rl-limited", PASSWORD).andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"));
        // The owner, from somewhere else, is not locked out by someone else's guesses.
        loginFrom("10.9.0.20", "rl-limited", PASSWORD).andExpect(status().isOk());
    }

    @Test
    void manyFailuresFromOneAddressBlockThatAddressEvenForOtherAccounts() throws Exception {
        String address = "10.9.0.3";
        for (int i = 0; i < 5; i++) {   // five different names, each far below its own limit of three
            loginFrom(address, "rl-nobody-" + i, "Wrong-password-1").andExpect(status().isUnauthorized());
        }
        createUser("rl-real", Role.USER, true);

        loginFrom(address, "rl-real", PASSWORD).andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"));
    }

    @Test
    void successfulSignInsDoNotUseUpTheFailureBudget() throws Exception {
        createUser("rl-steady", Role.USER, true);
        String address = "10.9.0.4";
        for (int i = 0; i < 8; i++) {
            loginFrom(address, "rl-steady", PASSWORD).andExpect(status().isOk());
        }
    }

    @Test
    void oversizedAuthBodiesAreRejectedBeforeTheyAreRead() throws Exception {
        String huge = "{\"identifier\":\"" + "a".repeat(70_000) + "\",\"password\":\"x\"}";

        mvc.perform(webClient(jsonPost(AUTH + "/login", "10.9.0.5", huge))).andExpect(status().isPayloadTooLarge());
        mvc.perform(jsonPost(AUTH + "/register", "10.9.0.5", huge)).andExpect(status().isPayloadTooLarge());
    }

    // ------------------------------------------------------------------ registration and email

    @Test
    void registrationsAreLimitedPerAddress() throws Exception {
        String address = "10.9.0.6";

        registerFrom(address, "rl-first").andExpect(status().isCreated());
        registerFrom(address, "rl-second").andExpect(status().isCreated());
        registerFrom(address, "rl-third").andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"));

        assertThat(users.findByUsername("rl-third")).isEmpty();
        registerFrom("10.9.0.60", "rl-third").andExpect(status().isCreated());   // another address is unaffected
    }

    @Test
    void emailRequestsHaveASilentPerAddressBudgetAndALoudPerClientOne() throws Exception {
        member("rl-quiet");
        String address = "10.9.0.7";

        forgotFrom(address, "rl-quiet@example.test").andExpect(status().isOk());
        assertThat(mailTo("rl-quiet@example.test")).hasSize(1);

        // Same answer, no mail: the mailbox owner cannot be flooded, and the caller learns nothing from the difference.
        MvcResult second = forgotFrom(address, "rl-quiet@example.test").andExpect(status().isOk()).andReturn();
        assertThat(mailTo("rl-quiet@example.test")).hasSize(1);
        assertThat(read(second).path("message").asText()).contains("If an account exists");

        // The client itself, however, is told to slow down.
        forgotFrom(address, "someone-else@example.test").andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"));
    }

    @Test
    void resendVerificationSharesTheSamePerClientBudget() throws Exception {
        String address = "10.9.0.8";
        for (int i = 0; i < 2; i++) {
            mvc.perform(jsonPost(AUTH + "/resend-verification", address, Map.of("email", "nobody" + i + "@example.test")))
                    .andExpect(status().isOk());
        }
        mvc.perform(jsonPost(AUTH + "/resend-verification", address, Map.of("email", "nobody9@example.test")))
                .andExpect(status().isTooManyRequests());
    }

    // ------------------------------------------------------------------ sessions and password change

    @Test
    void refreshIsThrottledPerAddressAndAThrottledCallDoesNotWipeTheCookie() throws Exception {
        User user = member("rl-refresher");
        String cookie = storeRefreshToken(user, Instant.now().plus(Duration.ofDays(1)), null);
        String address = "10.9.0.9";

        refreshFrom(address, null).andExpect(status().isUnauthorized());
        refreshFrom(address, null).andExpect(status().isUnauthorized());
        MvcResult limited = refreshFrom(address, cookie).andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After")).andReturn();

        // a 429 says nothing about the token, so the browser must keep it for the next, allowed, attempt
        assertThat(setCookieHeader(limited)).isNull();
        refreshFrom("10.9.0.90", cookie).andExpect(status().isOk());
    }

    @Test
    void passwordChangeAttemptsAreThrottledPerAccount() throws Exception {
        User user = member("rl-changer");
        String token = tokenFor(user);

        for (int i = 0; i < 2; i++) {
            changePassword(token, "Wrong-current-" + i, "Another-pass-77").andExpect(status().isBadRequest());
        }
        // Even the right current password is refused until the window passes: this is what stops password guessing
        // through a stolen access token.
        changePassword(token, PASSWORD, "Another-pass-77").andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"));
        assertThat(passwordEncoder.matches(PASSWORD, reload(user).getPasswordHash())).isTrue();
        JsonNode body = read(getAs(AUTH + "/me", token).andExpect(status().isOk()));
        assertThat(body.path("username").asText()).isEqualTo("rl-changer");
    }
}
