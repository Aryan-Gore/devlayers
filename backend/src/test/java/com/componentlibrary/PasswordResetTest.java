package com.componentlibrary;

import com.componentlibrary.account.mail.MailMessage;
import com.componentlibrary.entity.AccountStatus;
import com.componentlibrary.entity.Role;
import com.componentlibrary.entity.User;
import com.componentlibrary.security.OpaqueTokens;
import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;

import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.startsWith;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Forgot password and reset password: generic answers, hashed single-use expiring links, and every session ended. */
class PasswordResetTest extends AccountTestSupport {

    private static final String BAD_LINK = "This password reset link is invalid or has expired. Request a new one.";
    private static final String NEW_PASSWORD = "Another-pass-77";

    private ResultActions forgot(String email) throws Exception {
        return mvc.perform(post(AUTH + "/forgot-password").contentType("application/json")
                .content(json.writeValueAsString(Map.of("email", email))));
    }

    private ResultActions reset(String token, String password, String confirm) throws Exception {
        Map<String, Object> body = new HashMap<>();
        if (token != null) {
            body.put("token", token);
        }
        body.put("password", password);
        body.put("confirmPassword", confirm);
        return mvc.perform(post(AUTH + "/reset-password").contentType("application/json")
                .content(json.writeValueAsString(body)));
    }

    private ResultActions reset(String token, String password) throws Exception {
        return reset(token, password, password);
    }

    /** Asks for a link the way a person would and returns the token from the mail. */
    private String requestLink(User user) throws Exception {
        forgot(user.getEmail()).andExpect(status().isOk());
        return tokenIn(lastMailTo(user.getEmail()));
    }

    // ------------------------------------------------------------------ asking for a link

    @Test
    void aKnownAndAnUnknownAddressGetExactlyTheSameAnswer() throws Exception {
        member("una");

        JsonNode known = read(forgot("una@example.test").andExpect(status().isOk()));
        JsonNode unknown = read(forgot("nobody@example.test").andExpect(status().isOk()));

        assertThat(known).isEqualTo(unknown);
        assertThat(known.path("message").asText()).startsWith("If an account exists");
    }

    @Test
    void aKnownAddressGetsAnEmailWithAResetLinkAndNothingSecret() throws Exception {
        User una = member("una");

        forgot("una@example.test").andExpect(status().isOk());

        MailMessage mail = lastMailTo("una@example.test");
        assertThat(mail.subject()).isEqualTo("Reset your DevLayers password");
        assertThat(mail.body()).contains("http://localhost:5173/reset-password?token=")
                .doesNotContain(PASSWORD).doesNotContain(una.getPasswordHash());
        assertThat(OpaqueTokens.plausible(tokenIn(mail))).isTrue();
        assertThat(audits("PASSWORD_RESET_REQUESTED")).hasSize(1);
    }

    @Test
    void unknownSuspendedAndMalformedAddressesGetNoMailAndNoToken() throws Exception {
        createUser("sue", Role.USER, true, AccountStatus.SUSPENDED);

        forgot("nobody@example.test").andExpect(status().isOk());
        forgot("sue@example.test").andExpect(status().isOk());
        forgot("not-an-email").andExpect(status().isOk());
        forgot("").andExpect(status().isOk());

        assertThat(mail().outbox()).isEmpty();
        assertThat(resetTokens.count()).isZero();
    }

    @Test
    void theTokenIsStoredOnlyAsAHash() throws Exception {
        User una = member("una");

        String raw = requestLink(una);

        assertThat(resetTokens.findByTokenHash(raw)).isEmpty();
        assertThat(resetTokens.findByTokenHash(OpaqueTokens.sha256(raw))).isPresent();
        assertThat(resetTokens.findAll()).noneMatch(token -> token.getTokenHash().equals(raw));
    }

    @Test
    void theAddressIsMatchedWithoutCaringAboutCase() throws Exception {
        member("una");

        forgot("  UNA@Example.TEST ").andExpect(status().isOk());

        assertThat(mailTo("una@example.test")).hasSize(1);
    }

    @Test
    void aNewRequestKillsTheOlderLink() throws Exception {
        User una = member("una");
        String first = requestLink(una);
        String second = requestLink(una);

        reset(first, NEW_PASSWORD).andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").value(BAD_LINK));
        reset(second, NEW_PASSWORD).andExpect(status().isOk());
    }

    // ------------------------------------------------------------------ using the link

    @Test
    void resettingChangesThePasswordEndsEveryDeviceAndTellsTheOwner() throws Exception {
        User una = member("una");
        Session phone = signIn("una");
        Session laptop = signIn("una");
        assertThat(refreshTokens.countActiveForUser(una.getId(), Instant.now())).isEqualTo(2);
        String token = requestLink(una);

        reset(token, NEW_PASSWORD).andExpect(status().isOk())
                .andExpect(jsonPath("$.message").value("Your password was changed. Please sign in with the new password."));

        assertThat(refreshTokens.countActiveForUser(una.getId(), Instant.now())).isZero();
        refreshWith(phone.refreshToken()).andExpect(status().isUnauthorized());
        refreshWith(laptop.refreshToken()).andExpect(status().isUnauthorized());
        loginAs("una", PASSWORD).andExpect(status().isUnauthorized());
        loginAs("una", NEW_PASSWORD).andExpect(status().isOk());

        User stored = reload(una);
        assertThat(passwordEncoder.matches(NEW_PASSWORD, stored.getPasswordHash())).isTrue();
        assertThat(stored.getPasswordHash()).doesNotContain(NEW_PASSWORD);
        MailMessage notice = lastMailTo("una@example.test");
        assertThat(notice.subject()).isEqualTo("Your DevLayers password was changed");
        assertThat(notice.body()).doesNotContain(NEW_PASSWORD).doesNotContain(PASSWORD);
        assertThat(audits("PASSWORD_RESET")).hasSize(1);
    }

    @Test
    void resettingNeverSignsAnyoneIn() throws Exception {
        String token = requestLink(member("una"));

        MvcResult result = reset(token, NEW_PASSWORD).andExpect(status().isOk()).andReturn();

        assertThat(result.getResponse().getContentAsString()).doesNotContain("accessToken");
        assertThat(setCookieHeader(result)).isNull();
    }

    @Test
    void aLinkWorksOnlyOnce() throws Exception {
        User una = member("una");
        String token = requestLink(una);

        reset(token, NEW_PASSWORD).andExpect(status().isOk());
        reset(token, "Third-password-99").andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").value(BAD_LINK));

        assertThat(passwordEncoder.matches(NEW_PASSWORD, reload(una).getPasswordHash())).isTrue();
        assertThat(resetTokens.findByTokenHash(OpaqueTokens.sha256(token)).orElseThrow().isUsed()).isTrue();
    }

    @Test
    void anExpiredLinkIsRefusedAndTheOldPasswordStillWorks() throws Exception {
        User una = member("una");
        String token = storeResetToken(una, Instant.now().minus(Duration.ofSeconds(30)));

        reset(token, NEW_PASSWORD).andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").value(BAD_LINK));

        loginAs("una", PASSWORD).andExpect(status().isOk());
    }

    @Test
    void unknownAndMalformedTokensAreRefusedTheSameWay() throws Exception {
        reset(OpaqueTokens.generate(), NEW_PASSWORD).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(BAD_LINK));
        reset("short", NEW_PASSWORD).andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").value(BAD_LINK));
        reset("../../etc/passwd", NEW_PASSWORD).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value(BAD_LINK));
        reset(null, NEW_PASSWORD).andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").value(BAD_LINK));
    }

    @Test
    void aWeakPasswordIsRefusedAndTheLinkStaysUsable() throws Exception {
        User ursula = member("ursula");
        String token = requestLink(ursula);

        reset(token, "short1").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem(startsWith("password: "))));
        reset(token, "Ursula-rocks-2026").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem("password: must not contain your username")));
        reset(token, "password123").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem(startsWith("password: "))));
        assertThat(passwordEncoder.matches(PASSWORD, reload(ursula).getPasswordHash())).isTrue();

        reset(token, NEW_PASSWORD).andExpect(status().isOk());   // the failed attempts did not spend the link
    }

    @Test
    void aMismatchedConfirmationIsRefusedAndTheLinkStaysUsable() throws Exception {
        String token = requestLink(member("una"));

        reset(token, NEW_PASSWORD, "Different-pass-88").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem("confirmPassword: does not match the password")));

        reset(token, NEW_PASSWORD).andExpect(status().isOk());
    }

    @Test
    void aLinkCannotBeUsedOnceTheAccountIsSuspended() throws Exception {
        User una = member("una");
        String token = requestLink(una);
        User stored = reload(una);
        stored.setAccountStatus(AccountStatus.SUSPENDED);
        users.saveAndFlush(stored);

        reset(token, NEW_PASSWORD).andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").value(BAD_LINK));

        assertThat(passwordEncoder.matches(PASSWORD, reload(una).getPasswordHash())).isTrue();
    }

    @Test
    void resettingOneAccountLeavesEveryoneElseAlone() throws Exception {
        User una = member("una");
        User bob = member("bob");
        Session bobSession = signIn("bob");
        String token = requestLink(una);

        reset(token, NEW_PASSWORD).andExpect(status().isOk());

        assertThat(passwordEncoder.matches(PASSWORD, reload(bob).getPasswordHash())).isTrue();
        refreshWith(bobSession.refreshToken()).andExpect(status().isOk());
    }
}
