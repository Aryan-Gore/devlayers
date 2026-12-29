package com.componentlibrary;

import com.componentlibrary.account.mail.MailMessage;
import com.componentlibrary.entity.AccountStatus;
import com.componentlibrary.entity.Role;
import com.componentlibrary.entity.User;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;

import java.time.Instant;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.startsWith;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Changing the password while signed in: needs the current one, ends the other devices, keeps this one signed in. */
class ChangePasswordTest extends AccountTestSupport {

    private static final String NEW_PASSWORD = "Another-pass-77";

    private ResultActions change(String accessToken, String current, String next, String confirm) throws Exception {
        return postAs(AUTH + "/change-password", accessToken,
                Map.of("currentPassword", current, "newPassword", next, "confirmPassword", confirm));
    }

    private ResultActions change(String accessToken, String current, String next) throws Exception {
        return change(accessToken, current, next, next);
    }

    @Test
    void anonymousCallersCannotChangeAPassword() throws Exception {
        change(null, PASSWORD, NEW_PASSWORD).andExpect(status().isUnauthorized());
    }

    @Test
    void aChangeReturnsAFreshSessionAndSignsEveryOtherDeviceOut() throws Exception {
        User una = member("una");
        Session phone = signIn("una");
        Session laptop = signIn("una");

        MvcResult result = change(laptop.accessToken(), PASSWORD, NEW_PASSWORD).andExpect(status().isOk())
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andExpect(jsonPath("$.user.username").value("una")).andReturn();

        String newCookie = refreshCookie(result);
        assertThat(newCookie).isNotBlank().isNotEqualTo(phone.refreshToken()).isNotEqualTo(laptop.refreshToken());
        assertThat(result.getResponse().getContentAsString()).doesNotContain(newCookie);   // the cookie is never in the body
        assertThat(refreshTokens.countActiveForUser(una.getId(), Instant.now())).isEqualTo(1);

        refreshWith(phone.refreshToken()).andExpect(status().isUnauthorized());
        refreshWith(laptop.refreshToken()).andExpect(status().isUnauthorized());
        refreshWith(newCookie).andExpect(status().isOk());

        loginAs("una", PASSWORD).andExpect(status().isUnauthorized());
        loginAs("una", NEW_PASSWORD).andExpect(status().isOk());
        assertThat(passwordEncoder.matches(NEW_PASSWORD, reload(una).getPasswordHash())).isTrue();
        assertThat(audits("PASSWORD_CHANGED")).hasSize(1);
        MailMessage notice = lastMailTo("una@example.test");
        assertThat(notice.subject()).isEqualTo("Your DevLayers password was changed");
        assertThat(notice.body()).doesNotContain(PASSWORD).doesNotContain(NEW_PASSWORD);
    }

    @Test
    void aWrongCurrentPasswordIsABadRequestNeverA401SoTheClientDoesNotSignTheUserOut() throws Exception {
        User una = member("una");
        String token = tokenFor(una);

        change(token, "Not-my-password-1", NEW_PASSWORD).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem("currentPassword: is incorrect")));

        getAs(AUTH + "/me", token).andExpect(status().isOk());
        assertThat(passwordEncoder.matches(PASSWORD, reload(una).getPasswordHash())).isTrue();
        assertThat(audits("PASSWORD_CHANGED")).isEmpty();
    }

    @Test
    void theNewPasswordMustDifferFromTheCurrentOne() throws Exception {
        String token = tokenFor(member("una"));

        change(token, PASSWORD, PASSWORD).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem("newPassword: must be different from your current password")));
    }

    @Test
    void aWeakNewPasswordIsRefused() throws Exception {
        User una = member("una");
        String token = tokenFor(una);

        change(token, PASSWORD, "short1").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem(startsWith("newPassword: "))));
        change(token, PASSWORD, "onlyletters-here").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem("newPassword: must contain at least one digit")));

        assertThat(passwordEncoder.matches(PASSWORD, reload(una).getPasswordHash())).isTrue();
    }

    @Test
    void aMismatchedConfirmationIsRefused() throws Exception {
        User una = member("una");

        change(tokenFor(una), PASSWORD, NEW_PASSWORD, "Different-pass-88").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem("confirmPassword: does not match the new password")));

        assertThat(passwordEncoder.matches(PASSWORD, reload(una).getPasswordHash())).isTrue();
    }

    @Test
    void missingFieldsAreReportedTogether() throws Exception {
        postAs(AUTH + "/change-password", tokenFor(member("una")), "{}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem("currentPassword: is required")));
    }

    @Test
    void aSuspendedAccountsTokenCannotChangeAPasswordAnymore() throws Exception {
        User una = createUser("una", Role.USER, true);
        String token = tokenFor(una);
        User stored = reload(una);
        stored.setAccountStatus(AccountStatus.SUSPENDED);
        users.saveAndFlush(stored);

        change(token, PASSWORD, NEW_PASSWORD).andExpect(status().isUnauthorized());

        assertThat(passwordEncoder.matches(PASSWORD, reload(una).getPasswordHash())).isTrue();
    }
}
