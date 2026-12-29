package com.componentlibrary;

import com.componentlibrary.entity.AccountStatus;
import com.componentlibrary.entity.Role;
import com.componentlibrary.entity.User;
import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MvcResult;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** The platform overview and the audit log: correct numbers, filters that work, and no secrets in either. */
class AdminStatsApiTest extends SubmissionSupport {

    private static final String STATS = API + "/admin/statistics";
    private static final String LOGS = API + "/admin/audit-logs";
    private static final String USERS = API + "/admin/users";

    private User root;
    private User mia;
    private User ann;
    private String rootToken;
    private String miaToken;
    private String annToken;

    @BeforeEach
    void people() {
        root = administrator("root");
        mia = moderator("mia");
        ann = member("ann");
        rootToken = tokenFor(root);
        miaToken = tokenFor(mia);
        annToken = tokenFor(ann);
    }

    private List<Long> ids(JsonNode entries) {
        List<Long> ids = new ArrayList<>();
        for (JsonNode entry : entries) {
            ids.add(entry.path("id").asLong());
        }
        return ids;
    }

    // ------------------------------------------------------------------ statistics

    @Test
    void accountsAreCountedByRoleAndStatus() throws Exception {
        createUser("una", Role.USER, false);
        createUser("sue", Role.USER, true, AccountStatus.SUSPENDED);
        signIn("ann");   // the only sign-in, so the only "active in the last 30 days"

        getAs(STATS, rootToken).andExpect(status().isOk())
                .andExpect(jsonPath("$.users.total").value(5))
                .andExpect(jsonPath("$.users.verified").value(4))
                .andExpect(jsonPath("$.users.active").value(4))
                .andExpect(jsonPath("$.users.suspended").value(1))
                .andExpect(jsonPath("$.users.activeLast30Days").value(1))
                .andExpect(jsonPath("$.users.byRole.USER").value(3))
                .andExpect(jsonPath("$.users.byRole.MODERATOR").value(1))
                .andExpect(jsonPath("$.users.byRole.ADMIN").value(1));
    }

    @Test
    void submissionsAndTheQueueAreCounted() throws Exception {
        String a = idOf(submitOk(annToken, submission("stat-a")));
        String b = idOf(submitOk(annToken, submission("stat-b")));
        submitOk(annToken, submission("stat-c"));
        moderate(miaToken, a, "claim").andExpect(status().isOk());
        moderate(miaToken, b, "claim").andExpect(status().isOk());
        moderate(miaToken, b, "approve").andExpect(status().isOk());
        moderate(miaToken, b, "publish").andExpect(status().isOk());

        getAs(STATS, rootToken).andExpect(status().isOk())
                .andExpect(jsonPath("$.submissions").value(3))
                .andExpect(jsonPath("$.submissionsByStatus.PENDING").value(1))
                .andExpect(jsonPath("$.submissionsByStatus.UNDER_REVIEW").value(1))
                .andExpect(jsonPath("$.submissionsByStatus.PUBLISHED").value(1))
                .andExpect(jsonPath("$.submissionsByStatus.REJECTED").value(0))
                .andExpect(jsonPath("$.pendingQueue").value(2))
                .andExpect(jsonPath("$.publishedComponents").value(7));   // 6 in the fixture + the one just published
    }

    @Test
    void recentActivityIsTheLatestTenEntriesNewestFirst() throws Exception {
        for (int i = 0; i < 12; i++) {
            submitOk(annToken, submission("busy-" + i));
        }

        JsonNode recent = read(getAs(STATS, rootToken).andExpect(status().isOk())).path("recentActivity");

        assertThat(recent).hasSize(10);
        List<Long> ids = ids(recent);
        assertThat(ids).isSortedAccordingTo(java.util.Comparator.reverseOrder());
        assertThat(recent.get(0).path("action").asText()).isEqualTo("SUBMISSION_CREATED");
        assertThat(recent.get(0).path("actor").asText()).isEqualTo("ann");
    }

    // ------------------------------------------------------------------ audit log

    private void makeSomeHistory() throws Exception {
        patchAs(USERS + "/" + ann.getId() + "/status", rootToken, Map.of("status", "SUSPENDED", "reason", "spam-wave"))
                .andExpect(status().isOk());
        patchAs(USERS + "/" + ann.getId() + "/status", rootToken, Map.of("status", "ACTIVE")).andExpect(status().isOk());
        patchAs(USERS + "/" + ann.getId() + "/role", rootToken, Map.of("role", "MODERATOR")).andExpect(status().isOk());
    }

    @Test
    void theLogIsNewestFirstAndEachEntryNamesWhoDidWhatToWhom() throws Exception {
        makeSomeHistory();

        JsonNode page = read(getAs(LOGS, rootToken).andExpect(status().isOk()));

        JsonNode entries = page.path("data");
        assertThat(ids(entries)).isSortedAccordingTo(java.util.Comparator.reverseOrder());
        JsonNode newest = entries.get(0);
        assertThat(newest.path("action").asText()).isEqualTo("USER_ROLE_CHANGED");
        assertThat(newest.path("actor").asText()).isEqualTo("root");
        assertThat(newest.path("actorId").asLong()).isEqualTo(root.getId());
        assertThat(newest.path("entityType").asText()).isEqualTo("USER");
        assertThat(newest.path("entityId").asText()).isEqualTo(String.valueOf(ann.getId()));
        assertThat(newest.path("details").asText()).isEqualTo("USER -> MODERATOR");
        assertThat(newest.path("createdAt").asText()).isNotBlank();
    }

    @Test
    void theLogCanBeFilteredByActionEntityActorAndText() throws Exception {
        makeSomeHistory();

        JsonNode byAction = read(getAs(LOGS + "?action=user_suspended", rootToken).andExpect(status().isOk())).path("data");
        assertThat(byAction).hasSize(1);
        assertThat(byAction.get(0).path("details").asText()).isEqualTo("reason: spam-wave");

        JsonNode byActor = read(getAs(LOGS + "?actorId=" + root.getId(), rootToken)).path("data");
        assertThat(byActor).hasSize(3);
        assertThat(byActor.findValuesAsText("actor")).containsOnly("root");

        assertThat(read(getAs(LOGS + "?actorId=" + mia.getId(), rootToken)).path("data")).isEmpty();
        assertThat(read(getAs(LOGS + "?entityType=user", rootToken)).path("data").size()).isGreaterThanOrEqualTo(3);
        assertThat(read(getAs(LOGS + "?entityType=category", rootToken)).path("data")).isEmpty();
        assertThat(read(getAs(LOGS + "?search=SPAM-wave", rootToken)).path("data")).hasSize(1);
        assertThat(read(getAs(LOGS + "?search=" + ann.getId() + "&action=USER_REACTIVATED", rootToken)).path("data")).hasSize(1);
        assertThat(read(getAs(LOGS + "?action=USER_ROLE_CHANGED&actorId=" + mia.getId(), rootToken)).path("data")).isEmpty();
    }

    @Test
    void theLogIsPaginatedAndCapped() throws Exception {
        makeSomeHistory();
        long total = auditLogs.count();

        JsonNode first = read(getAs(LOGS + "?size=2&page=0", rootToken).andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(2)))
                .andExpect(jsonPath("$.pagination.totalItems").value((int) total))
                .andExpect(jsonPath("$.pagination.hasNextPage").value(true)));
        JsonNode second = read(getAs(LOGS + "?size=2&page=1", rootToken).andExpect(status().isOk())
                .andExpect(jsonPath("$.pagination.hasPreviousPage").value(true)));

        List<Long> both = new ArrayList<>(ids(first.path("data")));
        both.addAll(ids(second.path("data")));
        assertThat(both).doesNotHaveDuplicates().isSortedAccordingTo(java.util.Comparator.reverseOrder());
        getAs(LOGS + "?size=1000", rootToken).andExpect(jsonPath("$.pagination.pageSize").value(100));
    }

    @Test
    void badLogFiltersAreClientErrors() throws Exception {
        getAs(LOGS + "?page=-1", rootToken).andExpect(status().isBadRequest());
        getAs(LOGS + "?size=0", rootToken).andExpect(status().isBadRequest());
        getAs(LOGS + "?actorId=abc", rootToken).andExpect(status().isBadRequest());
        getAs(LOGS + "?search=" + "x".repeat(101), rootToken).andExpect(status().isBadRequest());
    }

    @Test
    void neitherTheLogNorTheOverviewEverContainsAPasswordOrAToken() throws Exception {
        String newPassword = "Another-pass-77";
        // a whole account life: register, verify, sign in, forget the password, reset it, change it again
        mvc.perform(post(AUTH + "/register").contentType("application/json").content(json.writeValueAsString(Map.of(
                "fullName", "Nina Newcomer", "username", "nina", "email", "nina@example.test",
                "password", PASSWORD, "confirmPassword", PASSWORD, "acceptTerms", true)))).andExpect(status().isCreated());
        String verificationToken = tokenIn(lastMailTo("nina@example.test"));
        mvc.perform(post(AUTH + "/verify-email").contentType("application/json")
                .content(json.writeValueAsString(Map.of("token", verificationToken)))).andExpect(status().isOk());
        Session first = signIn("nina");
        mvc.perform(post(AUTH + "/forgot-password").contentType("application/json")
                .content(json.writeValueAsString(Map.of("email", "nina@example.test")))).andExpect(status().isOk());
        String resetToken = tokenIn(lastMailTo("nina@example.test"));
        mvc.perform(post(AUTH + "/reset-password").contentType("application/json").content(json.writeValueAsString(
                Map.of("token", resetToken, "password", newPassword, "confirmPassword", newPassword)))).andExpect(status().isOk());
        Session second = signIn("nina", newPassword);
        postAs(AUTH + "/change-password", second.accessToken(), Map.of("currentPassword", newPassword,
                "newPassword", PASSWORD, "confirmPassword", PASSWORD)).andExpect(status().isOk());
        loginAs("nina", "Wrong-password-9").andExpect(status().isUnauthorized());

        MvcResult log = getAs(LOGS + "?size=100", rootToken).andExpect(status().isOk()).andReturn();
        MvcResult overview = getAs(STATS, rootToken).andExpect(status().isOk()).andReturn();

        assertThat(audits("USER_REGISTERED")).isNotEmpty();
        for (MvcResult result : List.of(log, overview)) {
            String body = result.getResponse().getContentAsString();
            assertThat(body).doesNotContain(PASSWORD).doesNotContain(newPassword).doesNotContain("Wrong-password-9")
                    .doesNotContain(verificationToken).doesNotContain(resetToken)
                    .doesNotContain(first.refreshToken()).doesNotContain(first.accessToken())
                    .doesNotContain(second.refreshToken()).doesNotContain(second.accessToken())
                    .doesNotContain("$2a$").doesNotContain("$2b$").doesNotContain("Bearer ");
        }
        // and the entries that do exist are the ones an administrator needs
        List<String> actions = read(log).path("data").findValuesAsText("action");
        assertThat(actions).contains("USER_REGISTERED", "EMAIL_VERIFIED", "PASSWORD_RESET_REQUESTED", "PASSWORD_RESET",
                "PASSWORD_CHANGED", "LOGIN_FAILED");
    }

    // ------------------------------------------------------------------ who may read them

    @Test
    void onlyAdministratorsReadTheOverviewAndTheLog() throws Exception {
        for (String path : new String[]{STATS, LOGS}) {
            getAs(path, miaToken).andExpect(status().isForbidden());
            getAs(path, annToken).andExpect(status().isForbidden());
            getAs(path, null).andExpect(status().isUnauthorized());
            getAs(path, rootToken).andExpect(status().isOk());
        }
    }
}
