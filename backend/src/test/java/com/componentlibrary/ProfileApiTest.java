package com.componentlibrary;

import com.componentlibrary.entity.AccountStatus;
import com.componentlibrary.entity.Role;
import com.componentlibrary.entity.User;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.ResultActions;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Own profile (read and edit) and the public profile: what may change, what is public, what is never exposed. */
class ProfileApiTest extends SubmissionSupport {

    private static final String ME = API + "/users/me";

    private User ada;
    private String adaToken;

    @BeforeEach
    void people() {
        ada = member("ada");
        adaToken = tokenFor(ada);
    }

    private ObjectNode profile() {
        ObjectNode body = json.createObjectNode();
        body.put("fullName", "Ada Lovelace");
        body.put("bio", "I build small, accessible components.");
        body.put("avatarUrl", "https://cdn.example.org/ada.png");
        body.put("websiteUrl", "https://ada.example.org");
        body.put("githubUrl", "https://github.com/ada");
        body.put("linkedinUrl", "https://www.linkedin.com/in/ada");
        return body;
    }

    private void publishFor(String ownerToken, String slug) throws Exception {
        String miaToken = tokenFor(moderator("mia-" + slug));
        String id = idOf(submitOk(ownerToken, submission(slug)));
        moderate(miaToken, id, "claim").andExpect(status().isOk());
        moderate(miaToken, id, "approve").andExpect(status().isOk());
        moderate(miaToken, id, "publish").andExpect(status().isOk());
    }

    // ------------------------------------------------------------------ my account

    @Test
    void meReturnsMyAccountAndProfileAndIsNeverCached() throws Exception {
        getAs(ME, adaToken).andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", containsString("no-store")))
                .andExpect(jsonPath("$.id").value(ada.getId().intValue()))
                .andExpect(jsonPath("$.username").value("ada"))
                .andExpect(jsonPath("$.email").value("ada@example.test"))
                .andExpect(jsonPath("$.role").value("USER"))
                .andExpect(jsonPath("$.status").value("ACTIVE"))
                .andExpect(jsonPath("$.emailVerified").value(true))
                .andExpect(jsonPath("$.profile").exists());

        String body = getAs(ME, adaToken).andReturn().getResponse().getContentAsString();
        assertThat(body).doesNotContain("passwordHash").doesNotContain("$2a$").doesNotContain("$2b$");
    }

    @Test
    void anonymousCallersCannotReadOrEditAProfile() throws Exception {
        getAs(ME, null).andExpect(status().isUnauthorized());   // not "no user called me"
        putAs(ME, null, profile()).andExpect(status().isUnauthorized());
    }

    @Test
    void anUpdateStoresTheEditableFieldsTidied() throws Exception {
        ObjectNode body = profile();
        body.put("fullName", "  Ada    Lovelace ");
        body.put("bio", "  I build small, accessible components.  ");

        putAs(ME, adaToken, body).andExpect(status().isOk())
                .andExpect(jsonPath("$.fullName").value("Ada Lovelace"))
                .andExpect(jsonPath("$.profile.bio").value("I build small, accessible components."))
                .andExpect(jsonPath("$.profile.avatarUrl").value("https://cdn.example.org/ada.png"))
                .andExpect(jsonPath("$.profile.websiteUrl").value("https://ada.example.org"))
                .andExpect(jsonPath("$.profile.githubUrl").value("https://github.com/ada"))
                .andExpect(jsonPath("$.profile.linkedinUrl").value("https://www.linkedin.com/in/ada"));

        getAs(ME, adaToken).andExpect(jsonPath("$.fullName").value("Ada Lovelace"))
                .andExpect(jsonPath("$.profile.githubUrl").value("https://github.com/ada"));
        assertThat(reload(ada).getFullName()).isEqualTo("Ada Lovelace");
    }

    @Test
    void blankValuesClearTheOptionalFields() throws Exception {
        putAs(ME, adaToken, profile()).andExpect(status().isOk());

        ObjectNode cleared = json.createObjectNode().put("fullName", "Ada Lovelace").put("bio", "   ")
                .put("websiteUrl", "").put("githubUrl", "");
        putAs(ME, adaToken, cleared).andExpect(status().isOk())
                .andExpect(jsonPath("$.profile.bio").doesNotExist())
                .andExpect(jsonPath("$.profile.websiteUrl").doesNotExist())
                .andExpect(jsonPath("$.profile.githubUrl").doesNotExist())
                .andExpect(jsonPath("$.profile.avatarUrl").doesNotExist());
    }

    @Test
    void roleStatusEmailAndUsernameCanNotBeChangedThroughTheProfile() throws Exception {
        ObjectNode body = profile();
        body.put("role", "ADMIN").put("status", "SUSPENDED").put("accountStatus", "SUSPENDED")
                .put("email", "evil@example.test").put("username", "evil").put("emailVerified", false)
                .put("id", 999_999).put("passwordHash", "x");

        putAs(ME, adaToken, body).andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("ada"))
                .andExpect(jsonPath("$.email").value("ada@example.test"))
                .andExpect(jsonPath("$.role").value("USER"));

        User stored = reload(ada);
        assertThat(stored.getRole()).isEqualTo(Role.USER);
        assertThat(stored.getAccountStatus()).isEqualTo(AccountStatus.ACTIVE);
        assertThat(stored.getEmail()).isEqualTo("ada@example.test");
        assertThat(stored.getUsername()).isEqualTo("ada");
        assertThat(stored.isEmailVerified()).isTrue();
        assertThat(stored.getId()).isEqualTo(ada.getId());
        assertThat(passwordEncoder.matches(PASSWORD, stored.getPasswordHash())).isTrue();
        assertThat(users.findByUsername("evil")).isEmpty();
    }

    @Test
    void everyProblemIsReportedAtOnce() throws Exception {
        ObjectNode body = json.createObjectNode();
        body.put("fullName", "");
        body.put("bio", "b".repeat(501));
        body.put("avatarUrl", "http://insecure.example/a.png");
        body.put("websiteUrl", "javascript:alert(1)");
        body.put("githubUrl", "https://evil.example/ada");
        body.put("linkedinUrl", "https://localhost/in/ada");

        putAs(ME, adaToken, body).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem("fullName: is required")))
                .andExpect(jsonPath("$.details", hasItem("bio: at most 500 characters")))
                .andExpect(jsonPath("$.details", hasItem("avatarUrl: must be a full address starting with https://")))
                .andExpect(jsonPath("$.details", hasItem("websiteUrl: must be a full address starting with https://")))
                .andExpect(jsonPath("$.details", hasItem("githubUrl: must be a github.com address")))
                .andExpect(jsonPath("$.details", hasItem("linkedinUrl: must use a public host name")));

        assertThat(reload(ada).getFullName()).isEqualTo("Ada Tester");   // nothing was applied
    }

    @Test
    void linksMustBePlainPublicHttpsAddresses() throws Exception {
        String[][] bad = {
                {"websiteUrl", "https://user:secret@example.org", "websiteUrl: must not contain a username or password"},
                {"websiteUrl", "https://127.0.0.1/admin", "websiteUrl: must use a public host name"},
                {"websiteUrl", "https://[::1]/", "websiteUrl: must use a public host name"},
                {"websiteUrl", "https://exa mple.org", "websiteUrl: must not contain spaces or control characters"},
                {"websiteUrl", "https://example.org/" + "a".repeat(200), "websiteUrl: at most 200 characters"},
                {"githubUrl", "https://notgithub.com/ada", "githubUrl: must be a github.com address"},
                {"linkedinUrl", "https://linkedin.com.evil.example/in/ada", "linkedinUrl: must be a linkedin.com address"},
                {"avatarUrl", "data:image/png;base64,AAAA", "avatarUrl: must be a full address starting with https://"},
                {"avatarUrl", "ftp://example.org/a.png", "avatarUrl: must be a full address starting with https://"}};
        for (String[] row : bad) {
            ObjectNode body = json.createObjectNode().put("fullName", "Ada Lovelace").put(row[0], row[1]);
            putAs(ME, adaToken, body).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.details", hasItem(row[2])));
        }

        // sub-domains of the allowed hosts are fine
        ObjectNode ok = json.createObjectNode().put("fullName", "Ada Lovelace")
                .put("githubUrl", "https://gist.github.com/ada").put("linkedinUrl", "https://uk.linkedin.com/in/ada");
        putAs(ME, adaToken, ok).andExpect(status().isOk());
    }

    @Test
    void aNameWithoutLettersOrWithControlCharactersIsRefused() throws Exception {
        putAs(ME, adaToken, Map.of("fullName", "12345")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem("fullName: must contain at least one letter")));
        putAs(ME, adaToken, Map.of("fullName", "A")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem("fullName: must be 2 to 80 characters")));
        putAs(ME, adaToken, "{\"fullName\":\"Ada\\u0007Lovelace\"}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem("fullName: contains control characters")));
    }

    @Test
    void anUnverifiedAccountMayStillEditItsOwnProfile() throws Exception {
        User una = createUser("una", Role.USER, false);

        putAs(ME, tokenFor(una), profile()).andExpect(status().isOk());
    }

    @Test
    void aSuspendedAccountsTokenCannotEditAProfile() throws Exception {
        User sue = createUser("sue", Role.USER, true, AccountStatus.SUSPENDED);

        putAs(ME, tokenFor(sue), profile()).andExpect(status().isUnauthorized());
        assertThat(reload(sue).getFullName()).isEqualTo("Sue Tester");
    }

    // ------------------------------------------------------------------ the public profile

    @Test
    void thePublicProfileShowsOnlyPublicInformation() throws Exception {
        putAs(ME, adaToken, profile()).andExpect(status().isOk());
        publishFor(adaToken, "ada-widget");
        submitOk(adaToken, submission("ada-pending"));   // still waiting: must not be listed or counted

        String body = mvcGetPublic("ada").andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("ada"))
                .andExpect(jsonPath("$.fullName").value("Ada Lovelace"))
                .andExpect(jsonPath("$.bio").value("I build small, accessible components."))
                .andExpect(jsonPath("$.avatarUrl").value("https://cdn.example.org/ada.png"))
                .andExpect(jsonPath("$.websiteUrl").value("https://ada.example.org"))
                .andExpect(jsonPath("$.githubUrl").value("https://github.com/ada"))
                .andExpect(jsonPath("$.linkedinUrl").value("https://www.linkedin.com/in/ada"))
                .andExpect(jsonPath("$.memberSince").isNotEmpty())
                .andExpect(jsonPath("$.contributions").value(1))
                .andExpect(jsonPath("$.components.length()").value(1))
                .andExpect(jsonPath("$.components[0].slug").value("ada-widget"))
                .andExpect(jsonPath("$.components[0].category").value("Forms"))
                .andExpect(jsonPath("$.components[0].publishedAt").isNotEmpty())
                .andReturn().getResponse().getContentAsString();

        assertThat(body).doesNotContain("ada@example.test").doesNotContain("\"email").doesNotContain("\"role\"")
                .doesNotContain("\"status\"").doesNotContain("\"id\"").doesNotContain("emailVerified")
                .doesNotContain("lastLoginAt").doesNotContain("passwordHash").doesNotContain("ada-pending");
    }

    @Test
    void theLookupIgnoresCase() throws Exception {
        mvcGetPublic("ADA").andExpect(status().isOk()).andExpect(jsonPath("$.username").value("ada"));
    }

    @Test
    void aModeratorsPublicProfileDoesNotRevealTheirRole() throws Exception {
        moderator("mia");

        String body = mvcGetPublic("mia").andExpect(status().isOk()).andReturn().getResponse().getContentAsString();

        assertThat(body).doesNotContain("MODERATOR").doesNotContain("role");
    }

    @Test
    void unknownSuspendedUnverifiedAndMalformedUsernamesAllLookTheSame() throws Exception {
        createUser("sue", Role.USER, true, AccountStatus.SUSPENDED);
        createUser("una", Role.USER, false);

        for (String username : new String[]{"nobody", "sue", "una", "a", "x".repeat(40), "bad%20name", "not.valid", "ada.lovelace"}) {
            mvcGetPublic(username).andExpect(status().isNotFound()).andExpect(jsonPath("$.message").value("User not found"));
        }
    }

    @Test
    void thePublicProfileIsReadableWithoutSigningIn() throws Exception {
        mvc.perform(get(API + "/users/ada")).andExpect(status().isOk());
    }

    private ResultActions mvcGetPublic(String username) throws Exception {
        return getAs(API + "/users/" + username, null);
    }
}
