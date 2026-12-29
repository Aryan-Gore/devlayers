package com.componentlibrary;

import com.componentlibrary.entity.Role;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * One table for the whole API: which kind of caller may reach which endpoint. "Allowed" means the request got past
 * authentication and authorization (the answer is whatever the endpoint itself says: 200, 400 for an empty body,
 * 404 for an unknown id, ...); it never means a 401 or 403, and never a 5xx.
 */
class AuthorizationMatrixTest extends AccountTestSupport {

    private record Call(HttpMethod method, String path, String body) {
        static Call get(String path) {
            return new Call(HttpMethod.GET, path, null);
        }

        static Call post(String path, String body) {
            return new Call(HttpMethod.POST, path, body);
        }

        @Override
        public String toString() {
            return method + " " + path;
        }
    }

    private static final String UNKNOWN_SUBMISSION = "00000000-0000-0000-0000-000000000000";

    /** Any signed-in account. */
    private static final List<Call> SIGNED_IN = List.of(
            Call.get(API + "/auth/me"),
            Call.post(API + "/auth/logout-all", null),
            Call.post(API + "/auth/change-password", "{}"),
            Call.get(API + "/users/me"),
            new Call(HttpMethod.PUT, API + "/users/me", "{}"),
            Call.get(API + "/dashboard/overview"),
            Call.get(API + "/dashboard/submissions"),
            Call.get(API + "/dashboard/favorites"),
            Call.get(API + "/dashboard/favorites/ids"),
            Call.post(API + "/dashboard/favorites/glass-card", null),
            new Call(HttpMethod.DELETE, API + "/dashboard/favorites/glass-card", null),
            Call.post(API + "/submissions", "{}"),
            new Call(HttpMethod.PUT, API + "/submissions/" + UNKNOWN_SUBMISSION, "{}"),
            Call.post(API + "/submissions/" + UNKNOWN_SUBMISSION + "/resubmit", null));

    /** MODERATOR and ADMIN only. */
    private static final List<Call> STAFF = List.of(
            Call.get(API + "/moderation/submissions"),
            Call.get(API + "/moderation/submissions/counts"),
            Call.get(API + "/moderation/submissions/" + UNKNOWN_SUBMISSION),
            Call.post(API + "/moderation/submissions/" + UNKNOWN_SUBMISSION + "/claim", "{}"),
            Call.post(API + "/moderation/submissions/" + UNKNOWN_SUBMISSION + "/approve", "{}"),
            Call.post(API + "/moderation/submissions/" + UNKNOWN_SUBMISSION + "/reject", "{}"),
            Call.post(API + "/moderation/submissions/" + UNKNOWN_SUBMISSION + "/request-changes", "{}"),
            Call.post(API + "/moderation/submissions/" + UNKNOWN_SUBMISSION + "/publish", "{}"));

    /** ADMIN only. */
    private static final List<Call> ADMIN_ONLY = List.of(
            Call.get(API + "/admin/users"),
            Call.get(API + "/admin/users/999999"),
            new Call(HttpMethod.PATCH, API + "/admin/users/999999/status", "{}"),
            new Call(HttpMethod.PATCH, API + "/admin/users/999999/role", "{}"),
            Call.get(API + "/admin/statistics"),
            Call.get(API + "/admin/audit-logs"),
            Call.get(API + "/admin/categories"),
            Call.post(API + "/admin/categories", "{}"),
            new Call(HttpMethod.PUT, API + "/admin/categories/999999", "{}"),
            new Call(HttpMethod.DELETE, API + "/admin/categories/999999", null));

    private String userToken;
    private String moderatorToken;
    private String adminToken;

    @BeforeEach
    void people() {
        userToken = tokenFor(member("ada"));
        moderatorToken = tokenFor(moderator("mia"));
        adminToken = tokenFor(administrator("root-user"));
    }

    private void expectStatus(List<Call> calls, String token, int expected) throws Exception {
        for (Call call : calls) {
            int actual = sendAs(call.method(), call.path(), token, call.body()).andReturn().getResponse().getStatus();
            assertThat(actual).as("%s as %s", call, token == null ? "anonymous" : "a signed-in account").isEqualTo(expected);
        }
    }

    private void expectAllowed(List<Call> calls, String token, String who) throws Exception {
        for (Call call : calls) {
            int actual = sendAs(call.method(), call.path(), token, call.body()).andReturn().getResponse().getStatus();
            assertThat(actual).as("%s as %s", call, who).isNotIn(401, 403).isLessThan(500);
        }
    }

    @Test
    void anonymousCallersAreAskedToSignInEverywherePrivate() throws Exception {
        expectStatus(SIGNED_IN, null, 401);
        expectStatus(STAFF, null, 401);
        expectStatus(ADMIN_ONLY, null, 401);
    }

    @Test
    void aPlainUserReachesTheirOwnAreaOnly() throws Exception {
        expectAllowed(SIGNED_IN, userToken, "a USER");
        expectStatus(STAFF, userToken, 403);
        expectStatus(ADMIN_ONLY, userToken, 403);
    }

    @Test
    void aModeratorReachesModerationButNeverAdministration() throws Exception {
        expectAllowed(SIGNED_IN, moderatorToken, "a MODERATOR");
        expectAllowed(STAFF, moderatorToken, "a MODERATOR");
        expectStatus(ADMIN_ONLY, moderatorToken, 403);
    }

    @Test
    void anAdministratorReachesEverything() throws Exception {
        expectAllowed(SIGNED_IN, adminToken, "an ADMIN");
        expectAllowed(STAFF, adminToken, "an ADMIN");
        expectAllowed(ADMIN_ONLY, adminToken, "an ADMIN");
    }

    @Test
    void aForbiddenAnswerNamesNoRoleAndLeaksNothing() throws Exception {
        sendAs(HttpMethod.GET, API + "/admin/users", userToken, null).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status").value(403))
                .andExpect(jsonPath("$.message").value("You do not have permission to do that."));
        sendAs(HttpMethod.GET, API + "/admin/users", null, null).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.message").value("Authentication is required, or your session has expired."));
    }

    @Test
    void theOpenPartOfTheSiteNeedsNoAccount() throws Exception {
        for (String path : List.of("/health", "/components", "/components/featured", "/components/popular",
                "/components/recent", "/components/facets", "/components/glass-card", "/components/glass-card/versions",
                "/categories", "/stats")) {
            getAs(API + path, null).andExpect(status().isOk());
        }
    }

    @Test
    void publicProfilesAreOpenButTheMeEndpointIsNotAPublicProfile() throws Exception {
        getAs(API + "/users/ada", null).andExpect(status().isOk());
        getAs(API + "/users/me", null).andExpect(status().isUnauthorized());
        getAs(API + "/users/nobody-here", null).andExpect(status().isNotFound());
    }

    @Test
    void everyUnlistedUrlIsDeniedByDefault() throws Exception {
        for (String path : List.of("/api/v1/nothing-here", "/api/v1/auth/nothing-here", "/api/v1/internal", "/api/v2/health",
                "/api/v1/admin", "/api/v1/moderation", "/api/v1/ADMIN/users", "/api/v1/admin/users/")) {
            getAs(path, null).andExpect(status().isUnauthorized());
        }
        for (String path : List.of("/api/v1/nothing-here", "/api/v1/ADMIN/users")) {
            getAs(path, userToken).andExpect(status().isForbidden());
        }
        // a plain user is refused on a trailing-slash variant of an admin URL too
        getAs(API + "/admin/users/", userToken).andExpect(status().isForbidden());
        getAs(API + "/moderation/submissions/", userToken).andExpect(status().isForbidden());
    }

    @Test
    void aRolePassedInTheRequestIsIgnored() throws Exception {
        // none of these is a way in: the role comes from the account in the database, nothing else
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(API + "/admin/users")
                        .header("Authorization", "Bearer " + userToken)
                        .header("X-Role", "ADMIN").header("X-User-Role", "ADMIN").header("X-Admin-Token", "test-token")
                        .param("role", "ADMIN"))
                .andExpect(status().isForbidden());
    }

    @Test
    void theOperatorImportKeepsItsOwnSecretAndIsNotOpenedByAnAccount() throws Exception {
        // an administrator account does not replace the import secret, and the secret does not give an account
        sendAs(HttpMethod.POST, API + "/admin/components/import", adminToken, "{}").andExpect(status().isUnauthorized());
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(API + "/admin/components/import")
                        .header("X-Admin-Token", "test-token").contentType("application/json").content("{}"))
                .andExpect(status().isBadRequest());
        assertThat(Role.values()).containsExactly(Role.USER, Role.MODERATOR, Role.ADMIN);
    }
}
