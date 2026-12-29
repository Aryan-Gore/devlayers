package com.componentlibrary;

import com.componentlibrary.account.mail.MailMessage;
import com.componentlibrary.entity.AccountStatus;
import com.componentlibrary.entity.Role;
import com.componentlibrary.entity.User;
import com.componentlibrary.security.OpaqueTokens;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Email verification: random single-use expiring links, and resend answers that never reveal who has an account. */
class EmailVerificationTest extends AccountTestSupport {

    private static final String BAD_LINK = "This verification link is invalid or has expired. Request a new one.";

    private ResultActions verify(String token) throws Exception {
        return mvc.perform(post(AUTH + "/verify-email").contentType("application/json")
                .content(json.writeValueAsString(Map.of("token", token))));
    }

    private ResultActions resend(String email) throws Exception {
        return mvc.perform(post(AUTH + "/resend-verification").contentType("application/json")
                .content(json.writeValueAsString(Map.of("email", email))));
    }

    @Test
    void theLinkFromTheRegistrationMailVerifiesTheAddress() throws Exception {
        mvc.perform(post(AUTH + "/register").contentType("application/json").content(json.writeValueAsString(Map.of(
                        "fullName", "Ada Lovelace", "username", "ada", "email", "ada@example.test",
                        "password", PASSWORD, "confirmPassword", PASSWORD, "acceptTerms", true))))
                .andExpect(status().isCreated());
        String token = tokenIn(lastMailTo("ada@example.test"));
        assertThat(users.findByUsername("ada").orElseThrow().isEmailVerified()).isFalse();

        verify(token).andExpect(status().isOk()).andExpect(jsonPath("$.message").value("Your email address is verified."));

        assertThat(users.findByUsername("ada").orElseThrow().isEmailVerified()).isTrue();
        assertThat(audits("EMAIL_VERIFIED")).hasSize(1);
    }

    @Test
    void aLinkWorksOnlyOnce() throws Exception {
        User una = createUser("una", Role.USER, false);
        String token = storeVerificationToken(una, Instant.now().plus(Duration.ofHours(1)));

        verify(token).andExpect(status().isOk());
        verify(token).andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").value(BAD_LINK));
        assertThat(verificationTokens.findByTokenHash(OpaqueTokens.sha256(token)).orElseThrow().isUsed()).isTrue();
    }

    @Test
    void anExpiredLinkIsRefusedAndTheAddressStaysUnverified() throws Exception {
        User una = createUser("una", Role.USER, false);
        String token = storeVerificationToken(una, Instant.now().minusSeconds(60));

        verify(token).andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").value(BAD_LINK));

        assertThat(reload(una).isEmailVerified()).isFalse();
        assertThat(audits("EMAIL_VERIFIED")).isEmpty();
    }

    @Test
    void unknownMalformedAndMissingTokensAllGetTheSameAnswer() throws Exception {
        createUser("una", Role.USER, false);

        verify("A".repeat(43)).andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").value(BAD_LINK));
        verify("garbage").andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").value(BAD_LINK));
        verify("").andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").value(BAD_LINK));
        mvc.perform(post(AUTH + "/verify-email").contentType("application/json").content("{}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").value(BAD_LINK));
    }

    @Test
    void theStoredValueIsTheHashSoTheDatabaseCannotBeUsedToVerifyAnAccount() throws Exception {
        User una = createUser("una", Role.USER, false);
        String token = storeVerificationToken(una, Instant.now().plus(Duration.ofHours(1)));
        String hash = verificationTokens.findAll().get(0).getTokenHash();

        verify(hash).andExpect(status().isBadRequest());   // presenting the stored hash as if it were the token

        assertThat(reload(una).isEmailVerified()).isFalse();
        verify(token).andExpect(status().isOk());
    }

    @Test
    void verifyingDoesNotSignAnyoneIn() throws Exception {
        User una = createUser("una", Role.USER, false);

        MvcResult result = verify(storeVerificationToken(una, Instant.now().plus(Duration.ofHours(1))))
                .andExpect(status().isOk()).andReturn();

        assertThat(result.getResponse().getHeaders("Set-Cookie")).isEmpty();
        assertThat(result.getResponse().getContentAsString()).doesNotContain("accessToken");
    }

    @Test
    void resendIssuesANewLinkAndKillsTheOldOne() throws Exception {
        User una = createUser("una", Role.USER, false);
        String old = storeVerificationToken(una, Instant.now().plus(Duration.ofHours(1)));

        resend("una@example.test").andExpect(status().isOk());

        MailMessage mail = lastMailTo("una@example.test");
        assertThat(mail.body()).contains("http://localhost:5173/verify-email?token=");
        String fresh = tokenIn(mail);
        assertThat(fresh).isNotEqualTo(old);
        verify(old).andExpect(status().isBadRequest());
        verify(fresh).andExpect(status().isOk());
        assertThat(reload(una).isEmailVerified()).isTrue();
    }

    @Test
    void resendAnswersTheSameWhetherOrNotTheAddressHasAnAccount() throws Exception {
        createUser("una", Role.USER, false);
        createUser("vera", Role.USER, true);
        createUser("sam", Role.USER, false, AccountStatus.SUSPENDED);

        MvcResult unverified = resend("una@example.test").andExpect(status().isOk()).andReturn();
        MvcResult alreadyVerified = resend("vera@example.test").andExpect(status().isOk()).andReturn();
        MvcResult suspended = resend("sam@example.test").andExpect(status().isOk()).andReturn();
        MvcResult unknown = resend("nobody@example.test").andExpect(status().isOk()).andReturn();
        MvcResult malformed = resend("not an email").andExpect(status().isOk()).andReturn();

        String expected = unverified.getResponse().getContentAsString();
        assertThat(expected).contains("message");
        assertThat(alreadyVerified.getResponse().getContentAsString()).isEqualTo(expected);
        assertThat(suspended.getResponse().getContentAsString()).isEqualTo(expected);
        assertThat(unknown.getResponse().getContentAsString()).isEqualTo(expected);
        assertThat(malformed.getResponse().getContentAsString()).isEqualTo(expected);

        // only the one account that needs a link received one
        assertThat(mail().outbox()).hasSize(1);
        assertThat(mailTo("una@example.test")).hasSize(1);
    }

    @Test
    void theVerificationMailHoldsNoPassword() throws Exception {
        createUser("una", Role.USER, false);

        resend("una@example.test").andExpect(status().isOk());

        assertThat(lastMailTo("una@example.test").body()).doesNotContain(PASSWORD).doesNotContainIgnoringCase("password");
    }

    @Test
    void anUnverifiedAccountMustVerifyBeforeItCanContribute() throws Exception {
        User una = createUser("una", Role.USER, false);
        String token = tokenFor(una);

        postAs(API + "/submissions", token, "{}").andExpect(status().isForbidden());

        verify(storeVerificationToken(una, Instant.now().plus(Duration.ofHours(1)))).andExpect(status().isOk());

        // verified now: the request gets past the verification check and is judged on its (empty) content instead
        postAs(API + "/submissions", token, "{}").andExpect(status().isBadRequest());
    }
}
