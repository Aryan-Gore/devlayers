package com.componentlibrary;

import com.componentlibrary.entity.AccountStatus;
import com.componentlibrary.entity.AuditLog;
import com.componentlibrary.entity.Role;
import com.componentlibrary.entity.User;
import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MvcResult;

import java.time.Instant;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** User administration: who can do what to whom, and what happens to the person's sessions. */
class AdminUserApiTest extends SubmissionSupport {

    private static final String USERS = API + "/admin/users";

    private User root;
    private User otherAdmin;
    private User mia;
    private User ann;
    private String rootToken;

    @BeforeEach
    void people() {
        root = administrator("root");
        otherAdmin = administrator("boss");
        mia = moderator("mia");
        ann = member("ann");
        rootToken = tokenFor(root);
    }

    private JsonNode firstWhere(JsonNode page, String username) {
        for (JsonNode row : page.path("data")) {
            if (username.equals(row.path("username").asText())) {
                return row;
            }
        }
        return null;
    }

    private List<String> usernames(JsonNode page) {
        return page.path("data").findValuesAsText("username");
    }

    // ------------------------------------------------------------------ listing, search, filters

    @Test
    void theListIsNewestFirstAndPaginated() throws Exception {
        for (int i = 0; i < 5; i++) {
            member("extra" + i);
        }
        long total = users.count();

        JsonNode first = read(getAs(USERS + "?size=3&page=0", rootToken).andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(3)))
                .andExpect(jsonPath("$.pagination.totalItems").value((int) total))
                .andExpect(jsonPath("$.pagination.pageSize").value(3))
                .andExpect(jsonPath("$.pagination.hasNextPage").value(true))
                .andExpect(jsonPath("$.pagination.hasPreviousPage").value(false)));
        assertThat(usernames(first)).containsExactly("extra4", "extra3", "extra2");

        JsonNode second = read(getAs(USERS + "?size=3&page=1", rootToken).andExpect(status().isOk())
                .andExpect(jsonPath("$.pagination.hasPreviousPage").value(true)));
        assertThat(usernames(second)).containsExactly("extra1", "extra0", "ann");
    }

    @Test
    void searchFindsUsernamesEmailsAndNamesIgnoringCase() throws Exception {
        member("searchable");
        member("someone-else");

        assertThat(usernames(read(getAs(USERS + "?search=SEARCHable", rootToken)))).containsExactly("searchable");
        assertThat(usernames(read(getAs(USERS + "?search=someone-else@example", rootToken)))).containsExactly("someone-else");
        // every term must match (here against the full name "Searchable Tester")
        assertThat(usernames(read(getAs(USERS + "?search=tester%20searchable", rootToken)))).containsExactly("searchable");
        assertThat(usernames(read(getAs(USERS + "?search=nobody-has-this", rootToken)))).isEmpty();
    }

    @Test
    void searchTreatsWildcardsAsPlainText() throws Exception {
        member("plain-user");

        assertThat(usernames(read(getAs(USERS + "?search=%25", rootToken)))).isEmpty();
        assertThat(usernames(read(getAs(USERS + "?search=_____", rootToken)))).isEmpty();
    }

    @Test
    void filtersByRoleAndStatus() throws Exception {
        createUser("sue", Role.USER, true, AccountStatus.SUSPENDED);
        createUser("mo-suspended", Role.MODERATOR, true, AccountStatus.SUSPENDED);

        assertThat(usernames(read(getAs(USERS + "?role=MODERATOR", rootToken)))).containsExactlyInAnyOrder("mia", "mo-suspended");
        assertThat(usernames(read(getAs(USERS + "?role=moderator&status=suspended", rootToken)))).containsExactly("mo-suspended");
        assertThat(usernames(read(getAs(USERS + "?status=SUSPENDED", rootToken)))).containsExactlyInAnyOrder("sue", "mo-suspended");
        assertThat(usernames(read(getAs(USERS + "?role=ADMIN", rootToken)))).containsExactlyInAnyOrder("root", "boss");
    }

    @Test
    void badFiltersAreClientErrors() throws Exception {
        getAs(USERS + "?role=OWNER", rootToken).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("role must be USER, MODERATOR or ADMIN"));
        getAs(USERS + "?status=BANNED", rootToken).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("status must be ACTIVE or SUSPENDED"));
        getAs(USERS + "?page=-1", rootToken).andExpect(status().isBadRequest());
        getAs(USERS + "?size=0", rootToken).andExpect(status().isBadRequest());
        getAs(USERS + "?search=" + "x".repeat(101), rootToken).andExpect(status().isBadRequest());
    }

    @Test
    void thePageSizeIsCapped() throws Exception {
        getAs(USERS + "?size=1000", rootToken).andExpect(status().isOk())
                .andExpect(jsonPath("$.pagination.pageSize").value(100));
    }

    @Test
    void listsAndDetailsNeverContainPasswordHashesOrTokens() throws Exception {
        signIn("ann");

        String list = getAs(USERS, rootToken).andReturn().getResponse().getContentAsString();
        String detail = getAs(USERS + "/" + ann.getId(), rootToken).andReturn().getResponse().getContentAsString();

        for (String body : List.of(list, detail)) {
            assertThat(body).doesNotContain("$2a$").doesNotContain("$2b$").doesNotContain("passwordHash")
                    .doesNotContain("tokenHash").doesNotContain("refreshToken").doesNotContain(PASSWORD);
        }
    }

    // ------------------------------------------------------------------ one user

    @Test
    void theDetailShowsSubmissionsAndSessions() throws Exception {
        Session session = signIn("ann");
        submitOk(session.accessToken(), submission("ann-one"));
        submitOk(session.accessToken(), submission("ann-two"));

        getAs(USERS + "/" + ann.getId(), rootToken).andExpect(status().isOk())
                .andExpect(jsonPath("$.user.username").value("ann"))
                .andExpect(jsonPath("$.user.role").value("USER"))
                .andExpect(jsonPath("$.user.status").value("ACTIVE"))
                .andExpect(jsonPath("$.user.emailVerified").value(true))
                .andExpect(jsonPath("$.activeSessions").value(1))
                .andExpect(jsonPath("$.submissions").value(2))
                .andExpect(jsonPath("$.submissionsByStatus.PENDING").value(2))
                .andExpect(jsonPath("$.submissionsByStatus.PUBLISHED").value(0))
                .andExpect(jsonPath("$.favorites").value(0))
                .andExpect(jsonPath("$.profile").exists());
    }

    @Test
    void anUnknownUserIsNotFound() throws Exception {
        getAs(USERS + "/9999999", rootToken).andExpect(status().isNotFound());
        patchAs(USERS + "/9999999/status", rootToken, Map.of("status", "SUSPENDED")).andExpect(status().isNotFound());
        patchAs(USERS + "/9999999/role", rootToken, Map.of("role", "MODERATOR")).andExpect(status().isNotFound());
    }

    // ------------------------------------------------------------------ suspending and reactivating

    @Test
    void suspendingAnAccountEndsItsSessionsAtOnce() throws Exception {
        Session session = signIn("ann");
        getAs(AUTH + "/me", session.accessToken()).andExpect(status().isOk());

        patchAs(USERS + "/" + ann.getId() + "/status", rootToken, Map.of("status", "SUSPENDED", "reason", "spam"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SUSPENDED"))
                .andExpect(jsonPath("$.username").value("ann"));

        // the access token still verifies cryptographically, but the account is read from the database on every call
        getAs(AUTH + "/me", session.accessToken()).andExpect(status().isUnauthorized());
        refreshWith(session.refreshToken()).andExpect(status().isUnauthorized());
        loginAs("ann", PASSWORD).andExpect(status().isForbidden());
        assertThat(refreshTokens.countActiveForUser(ann.getId(), Instant.now())).isZero();

        List<AuditLog> entries = audits("USER_SUSPENDED");
        assertThat(entries).hasSize(1);
        assertThat(entries.get(0).getActorUserId()).isEqualTo(root.getId());
        assertThat(entries.get(0).getEntityId()).isEqualTo(String.valueOf(ann.getId()));
        assertThat(entries.get(0).getDetails()).isEqualTo("reason: spam");
    }

    @Test
    void reactivatingLetsThePersonSignInAgain() throws Exception {
        patchAs(USERS + "/" + ann.getId() + "/status", rootToken, Map.of("status", "SUSPENDED")).andExpect(status().isOk());
        loginAs("ann", PASSWORD).andExpect(status().isForbidden());

        patchAs(USERS + "/" + ann.getId() + "/status", rootToken, Map.of("status", "active"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("ACTIVE"));

        loginAs("ann", PASSWORD).andExpect(status().isOk());
        assertThat(audits("USER_REACTIVATED")).hasSize(1);
    }

    @Test
    void settingTheSameStatusAgainChangesNothingAndWritesNoAuditEntry() throws Exception {
        patchAs(USERS + "/" + ann.getId() + "/status", rootToken, Map.of("status", "ACTIVE")).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACTIVE"));

        assertThat(audits("USER_REACTIVATED")).isEmpty();
        assertThat(audits("USER_SUSPENDED")).isEmpty();
    }

    @Test
    void invalidStatusRequestsAreRefused() throws Exception {
        String path = USERS + "/" + ann.getId() + "/status";

        patchAs(path, rootToken, Map.of("status", "BANNED")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("status must be ACTIVE or SUSPENDED"));
        patchAs(path, rootToken, "{}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem("status: must be ACTIVE or SUSPENDED")));
        patchAs(path, rootToken, Map.of("status", "SUSPENDED", "reason", "x".repeat(301))).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem("reason: at most 300 characters")));

        assertThat(reload(ann).getAccountStatus()).isEqualTo(AccountStatus.ACTIVE);
    }

    @Test
    void anAdministratorCannotSuspendThemselvesOrAnotherAdministrator() throws Exception {
        patchAs(USERS + "/" + root.getId() + "/status", rootToken, Map.of("status", "SUSPENDED"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message").value("You cannot change the status of your own account."));
        patchAs(USERS + "/" + otherAdmin.getId() + "/status", rootToken, Map.of("status", "SUSPENDED"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message").value("Administrator accounts cannot be changed through the API."));

        assertThat(reload(root).getAccountStatus()).isEqualTo(AccountStatus.ACTIVE);
        assertThat(reload(otherAdmin).getAccountStatus()).isEqualTo(AccountStatus.ACTIVE);
        assertThat(audits("USER_SUSPENDED")).isEmpty();
    }

    // ------------------------------------------------------------------ roles

    @Test
    void aVerifiedActiveUserCanBeMadeAModeratorAndTheirOldTokenWorksAtOnce() throws Exception {
        String annToken = tokenFor(ann);
        getAs(MODERATION, annToken).andExpect(status().isForbidden());

        patchAs(USERS + "/" + ann.getId() + "/role", rootToken, Map.of("role", "MODERATOR"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.role").value("MODERATOR"));

        // the role is not inside the token: it is read from the database on every request
        getAs(MODERATION, annToken).andExpect(status().isOk());
        assertThat(reload(ann).getRole()).isEqualTo(Role.MODERATOR);
        List<AuditLog> entries = audits("USER_ROLE_CHANGED");
        assertThat(entries).hasSize(1);
        assertThat(entries.get(0).getDetails()).isEqualTo("USER -> MODERATOR");
        assertThat(entries.get(0).getActorUserId()).isEqualTo(root.getId());
    }

    @Test
    void demotionTakesEffectImmediately() throws Exception {
        String miaToken = tokenFor(mia);
        getAs(MODERATION, miaToken).andExpect(status().isOk());

        patchAs(USERS + "/" + mia.getId() + "/role", rootToken, Map.of("role", "user"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.role").value("USER"));

        getAs(MODERATION, miaToken).andExpect(status().isForbidden());
        assertThat(audits("USER_ROLE_CHANGED").get(0).getDetails()).isEqualTo("MODERATOR -> USER");
    }

    @Test
    void theApiNeverCreatesAnAdministrator() throws Exception {
        patchAs(USERS + "/" + ann.getId() + "/role", rootToken, Map.of("role", "ADMIN")).andExpect(status().isForbidden());
        patchAs(USERS + "/" + mia.getId() + "/role", rootToken, Map.of("role", "ADMIN")).andExpect(status().isForbidden());

        assertThat(reload(ann).getRole()).isEqualTo(Role.USER);
        assertThat(reload(mia).getRole()).isEqualTo(Role.MODERATOR);
        assertThat(audits("USER_ROLE_CHANGED")).isEmpty();
    }

    @Test
    void onlyActiveVerifiedAccountsCanBecomeModerators() throws Exception {
        User unverified = createUser("una", Role.USER, false);
        User suspended = createUser("sue", Role.USER, true, AccountStatus.SUSPENDED);
        String message = "Only active accounts with a verified email address can become moderators.";

        patchAs(USERS + "/" + unverified.getId() + "/role", rootToken, Map.of("role", "MODERATOR"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").value(message));
        patchAs(USERS + "/" + suspended.getId() + "/role", rootToken, Map.of("role", "MODERATOR"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").value(message));

        assertThat(reload(unverified).getRole()).isEqualTo(Role.USER);
        assertThat(reload(suspended).getRole()).isEqualTo(Role.USER);
    }

    @Test
    void invalidRolesAreRefused() throws Exception {
        String path = USERS + "/" + ann.getId() + "/role";

        patchAs(path, rootToken, Map.of("role", "OWNER")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("role must be USER, MODERATOR or ADMIN"));
        patchAs(path, rootToken, "{}").andExpect(status().isBadRequest());
    }

    @Test
    void nobodyChangesTheirOwnRoleOrAnotherAdministratorsRole() throws Exception {
        patchAs(USERS + "/" + root.getId() + "/role", rootToken, Map.of("role", "USER")).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message").value("You cannot change the role of your own account."));
        patchAs(USERS + "/" + otherAdmin.getId() + "/role", rootToken, Map.of("role", "USER")).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message").value("Administrator accounts cannot be changed through the API."));

        assertThat(reload(root).getRole()).isEqualTo(Role.ADMIN);
        assertThat(reload(otherAdmin).getRole()).isEqualTo(Role.ADMIN);
    }

    @Test
    void moderatorsAndUsersCannotEscalateThemselvesOrTouchAdministrators() throws Exception {
        String miaToken = tokenFor(mia);
        String annToken = tokenFor(ann);

        patchAs(USERS + "/" + mia.getId() + "/role", miaToken, Map.of("role", "ADMIN")).andExpect(status().isForbidden());
        patchAs(USERS + "/" + ann.getId() + "/role", annToken, Map.of("role", "ADMIN")).andExpect(status().isForbidden());
        patchAs(USERS + "/" + ann.getId() + "/role", annToken, Map.of("role", "MODERATOR")).andExpect(status().isForbidden());
        patchAs(USERS + "/" + root.getId() + "/status", miaToken, Map.of("status", "SUSPENDED")).andExpect(status().isForbidden());
        patchAs(USERS + "/" + otherAdmin.getId() + "/role", miaToken, Map.of("role", "USER")).andExpect(status().isForbidden());
        getAs(USERS, miaToken).andExpect(status().isForbidden());
        getAs(USERS, annToken).andExpect(status().isForbidden());
        getAs(USERS, null).andExpect(status().isUnauthorized());

        assertThat(reload(mia).getRole()).isEqualTo(Role.MODERATOR);
        assertThat(reload(ann).getRole()).isEqualTo(Role.USER);
        assertThat(reload(root).getAccountStatus()).isEqualTo(AccountStatus.ACTIVE);
        assertThat(reload(otherAdmin).getRole()).isEqualTo(Role.ADMIN);
        assertThat(audits("USER_ROLE_CHANGED")).isEmpty();
    }

    @Test
    void aForgedRoleInTheBodyOrHeadersChangesNothing() throws Exception {
        String annToken = tokenFor(ann);

        MvcResult result = patchAs(USERS + "/" + ann.getId() + "/role", annToken, "{\"role\":\"ADMIN\",\"admin\":true}")
                .andReturn();

        assertThat(result.getResponse().getStatus()).isEqualTo(403);
        assertThat(reload(ann).getRole()).isEqualTo(Role.USER);
    }
}
