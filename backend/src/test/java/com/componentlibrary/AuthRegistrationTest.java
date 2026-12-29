package com.componentlibrary;

import com.componentlibrary.account.mail.MailMessage;
import com.componentlibrary.entity.AccountStatus;
import com.componentlibrary.entity.Role;
import com.componentlibrary.entity.User;
import com.componentlibrary.security.OpaqueTokens;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.startsWith;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Registration: what is stored, what is refused, and what is never revealed or stored in clear. */
class AuthRegistrationTest extends AccountTestSupport {

    private ObjectNode registration(String username, String email) {
        ObjectNode body = json.createObjectNode();
        body.put("fullName", "Ada Lovelace");
        body.put("username", username);
        body.put("email", email);
        body.put("password", PASSWORD);
        body.put("confirmPassword", PASSWORD);
        body.put("acceptTerms", true);
        return body;
    }

    private ResultActions register(ObjectNode body) throws Exception {
        return mvc.perform(post(AUTH + "/register").contentType("application/json").content(json.writeValueAsString(body)));
    }

    @Test
    void registrationCreatesAnUnverifiedUserAndSendsAVerificationMail() throws Exception {
        register(registration("ada", "ada@example.test"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.message", containsString("ada@example.test")));

        User user = users.findByUsername("ada").orElseThrow();
        assertThat(user.getRole()).isEqualTo(Role.USER);
        assertThat(user.getAccountStatus()).isEqualTo(AccountStatus.ACTIVE);
        assertThat(user.isEmailVerified()).isFalse();
        assertThat(user.getTermsAcceptedAt()).isNotNull();
        assertThat(user.getFullName()).isEqualTo("Ada Lovelace");
        assertThat(profiles.findByUser_Id(user.getId())).isPresent();
        assertThat(audits("USER_REGISTERED")).hasSize(1);

        MailMessage mail = lastMailTo("ada@example.test");
        assertThat(mail.subject()).containsIgnoringCase("confirm");
        assertThat(mail.body()).contains("http://localhost:5173/verify-email?token=");
        assertThat(OpaqueTokens.plausible(tokenIn(mail))).isTrue();
    }

    @Test
    void thePasswordIsStoredAsABcryptHashAndNeverReturnedOrMailed() throws Exception {
        MvcResult result = register(registration("ada", "ada@example.test")).andExpect(status().isCreated()).andReturn();

        User user = users.findByUsername("ada").orElseThrow();
        assertThat(user.getPasswordHash()).startsWith("$2").isNotEqualTo(PASSWORD).doesNotContain(PASSWORD);
        assertThat(passwordEncoder.matches(PASSWORD, user.getPasswordHash())).isTrue();
        assertThat(result.getResponse().getContentAsString()).doesNotContain(PASSWORD).doesNotContain(user.getPasswordHash());
        assertThat(lastMailTo("ada@example.test").body()).doesNotContain(PASSWORD);
    }

    @Test
    void theVerificationTokenIsStoredOnlyAsAHash() throws Exception {
        register(registration("ada", "ada@example.test")).andExpect(status().isCreated());

        String raw = tokenIn(lastMailTo("ada@example.test"));
        assertThat(verificationTokens.findByTokenHash(raw)).isEmpty();
        assertThat(verificationTokens.findByTokenHash(OpaqueTokens.sha256(raw))).isPresent();
        assertThat(verificationTokens.findAll()).noneMatch(token -> token.getTokenHash().equals(raw));
    }

    @Test
    void aRoleOrStatusInTheBodyIsIgnored() throws Exception {
        ObjectNode body = registration("ada", "ada@example.test");
        body.put("role", "ADMIN");
        body.put("accountStatus", "ACTIVE");
        body.put("emailVerified", true);
        register(body).andExpect(status().isCreated());

        User user = users.findByUsername("ada").orElseThrow();
        assertThat(user.getRole()).isEqualTo(Role.USER);
        assertThat(user.isEmailVerified()).isFalse();
    }

    @Test
    void registrationDoesNotSignAnyoneIn() throws Exception {
        MvcResult result = register(registration("ada", "ada@example.test")).andExpect(status().isCreated()).andReturn();

        assertThat(result.getResponse().getHeaders("Set-Cookie")).isEmpty();
        assertThat(result.getResponse().getContentAsString()).doesNotContain("accessToken");
        assertThat(refreshTokens.count()).isZero();
    }

    @Test
    void validationReportsEveryProblemAtOnce() throws Exception {
        mvc.perform(post(AUTH + "/register").contentType("application/json").content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem(startsWith("fullName:"))))
                .andExpect(jsonPath("$.details", hasItem(startsWith("username:"))))
                .andExpect(jsonPath("$.details", hasItem(startsWith("email:"))))
                .andExpect(jsonPath("$.details", hasItem(startsWith("password:"))))
                .andExpect(jsonPath("$.details", hasItem(startsWith("acceptTerms:"))));
        assertThat(users.count()).isZero();
    }

    @ParameterizedTest
    @ValueSource(strings = {"short1A", "onlyletterslong", "12345678901234", "password123456", "aaaaaaaaaa1"})
    void weakPasswordsAreRefused(String weak) throws Exception {
        ObjectNode body = registration("ada", "ada@example.test");
        body.put("password", weak);
        body.put("confirmPassword", weak);

        register(body).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem(startsWith("password:"))));
        assertThat(users.count()).isZero();
    }

    @Test
    void aPasswordBuiltFromTheUsernameOrEmailIsRefused() throws Exception {
        ObjectNode withUsername = registration("marvin", "m@example.test");
        withUsername.put("password", "marvin-Correct-42");
        withUsername.put("confirmPassword", "marvin-Correct-42");
        register(withUsername).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem(containsString("username"))));

        ObjectNode withEmail = registration("zed", "zachary@example.test");
        withEmail.put("password", "zachary-Correct-42");
        withEmail.put("confirmPassword", "zachary-Correct-42");
        register(withEmail).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem(containsString("email"))));
    }

    @ParameterizedTest
    @ValueSource(strings = {"admin", "moderator", "me", "ab", "has space", "-leading-dash", "UPPER.dot", "a-very-long-username-that-goes-on-and-on"})
    void reservedAndMalformedUsernamesAreRefused(String username) throws Exception {
        register(registration(username, "someone@example.test")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem(startsWith("username:"))));
    }

    @ParameterizedTest
    @ValueSource(strings = {"not-an-email", "a@b", "two@@example.test", ".dot@example.test", "a..b@example.test", "spaces in@example.test"})
    void malformedEmailAddressesAreRefused(String email) throws Exception {
        register(registration("ada", email)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem(startsWith("email:"))));
    }

    @Test
    void aMismatchedConfirmationAndMissingTermsAreRefused() throws Exception {
        ObjectNode mismatch = registration("ada", "ada@example.test");
        mismatch.put("confirmPassword", PASSWORD + "x");
        register(mismatch).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem(startsWith("confirmPassword:"))));

        ObjectNode noTerms = registration("ada", "ada@example.test");
        noTerms.put("acceptTerms", false);
        register(noTerms).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem(startsWith("acceptTerms:"))));
        assertThat(users.count()).isZero();
    }

    @Test
    void duplicateUsernamesAndEmailsAreRefusedCaseInsensitively() throws Exception {
        register(registration("ada", "ada@example.test")).andExpect(status().isCreated());

        register(registration("ADA", "other@example.test")).andExpect(status().isConflict())
                .andExpect(jsonPath("$.details", hasItem(startsWith("username:"))));
        register(registration("other", "ADA@Example.TEST")).andExpect(status().isConflict())
                .andExpect(jsonPath("$.details", hasItem(startsWith("email:"))));
        assertThat(users.count()).isEqualTo(1);
    }

    @Test
    void usernamesAndEmailsAreTrimmedAndStoredInLowerCase() throws Exception {
        ObjectNode body = registration("  MixedCase  ", "  Mixed.Case@Example.TEST ");
        body.put("fullName", "   Ada    Lovelace ");
        register(body).andExpect(status().isCreated());

        User user = users.findByUsername("mixedcase").orElseThrow();
        assertThat(user.getEmail()).isEqualTo("mixed.case@example.test");
        assertThat(user.getFullName()).isEqualTo("Ada Lovelace");
        assertThat(lastMailTo("mixed.case@example.test")).isNotNull();
    }

    @Test
    void aBodyThatIsNotJsonIsRefused() throws Exception {
        mvc.perform(post(AUTH + "/register").contentType("application/json").content("not json"))
                .andExpect(status().isBadRequest());
        mvc.perform(post(AUTH + "/register").contentType("application/json"))
                .andExpect(status().isBadRequest());
    }
}
