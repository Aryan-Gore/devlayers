package com.componentlibrary;

import com.componentlibrary.entity.Component;
import com.componentlibrary.entity.ComponentStatus;
import com.componentlibrary.entity.Role;
import com.componentlibrary.entity.User;
import com.componentlibrary.repository.UserFavoriteRepository;
import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** The signed-in user's own overview, submissions and saved components. Everything is scoped to the caller. */
class DashboardApiTest extends SubmissionSupport {

    private static final String DASHBOARD = API + "/dashboard";
    private static final String FAVORITES = DASHBOARD + "/favorites";

    @Autowired UserFavoriteRepository favoritesRepository;

    private User ann;
    private User bob;
    private String annToken;
    private String bobToken;
    private String miaToken;

    @BeforeEach
    void people() {
        ann = member("ann");
        bob = member("bob");
        annToken = tokenFor(ann);
        bobToken = tokenFor(bob);
        miaToken = tokenFor(moderator("mia"));
    }

    private List<String> slugs(JsonNode page) {
        return page.path("data").findValuesAsText("slug");
    }

    // ------------------------------------------------------------------ overview

    @Test
    void aNewAccountStartsWithZeroEverywhere() throws Exception {
        getAs(DASHBOARD + "/overview", annToken).andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(0))
                .andExpect(jsonPath("$.published").value(0))
                .andExpect(jsonPath("$.pending").value(0))
                .andExpect(jsonPath("$.rejected").value(0))
                .andExpect(jsonPath("$.changesRequested").value(0))
                .andExpect(jsonPath("$.favorites").value(0))
                .andExpect(jsonPath("$.byStatus.PENDING").value(0))
                .andExpect(jsonPath("$.byStatus.PUBLISHED").value(0));
    }

    @Test
    void theOverviewCountsOnlyMyOwnSubmissionsByStatus() throws Exception {
        String a = idOf(submitOk(annToken, submission("dash-a")));
        String b = idOf(submitOk(annToken, submission("dash-b")));
        String c = idOf(submitOk(annToken, submission("dash-c")));
        submitOk(annToken, submission("dash-d"));
        submitOk(bobToken, submission("bobs-one"));
        moderate(miaToken, a, "claim").andExpect(status().isOk());
        moderate(miaToken, a, "request-changes", reason("Please add a dark variant")).andExpect(status().isOk());
        moderate(miaToken, b, "claim").andExpect(status().isOk());
        moderate(miaToken, b, "approve").andExpect(status().isOk());
        moderate(miaToken, b, "publish").andExpect(status().isOk());
        moderate(miaToken, c, "claim").andExpect(status().isOk());
        moderate(miaToken, c, "reject", reason("This duplicates an existing component")).andExpect(status().isOk());

        getAs(DASHBOARD + "/overview", annToken).andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(4))
                .andExpect(jsonPath("$.published").value(1))
                .andExpect(jsonPath("$.rejected").value(1))
                .andExpect(jsonPath("$.changesRequested").value(1))
                .andExpect(jsonPath("$.pending").value(2))   // d is waiting for a moderator, a for the contributor
                .andExpect(jsonPath("$.byStatus.PENDING").value(1))
                .andExpect(jsonPath("$.byStatus.CHANGES_REQUESTED").value(1))
                .andExpect(jsonPath("$.byStatus.DRAFT").doesNotExist());
        getAs(DASHBOARD + "/overview", bobToken).andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.published").value(0));
    }

    // ------------------------------------------------------------------ my submissions

    @Test
    void myListIsNewestFirstPaginatedAndNeverShowsOtherPeoplesWork() throws Exception {
        for (int i = 1; i <= 4; i++) {
            submitOk(annToken, submission("mine-" + i));
        }
        submitOk(bobToken, submission("not-mine"));

        JsonNode first = read(getAs(DASHBOARD + "/submissions?size=3", annToken).andExpect(status().isOk())
                .andExpect(jsonPath("$.pagination.totalItems").value(4))
                .andExpect(jsonPath("$.pagination.hasNextPage").value(true)));
        JsonNode second = read(getAs(DASHBOARD + "/submissions?size=3&page=1", annToken));

        assertThat(slugs(first)).containsExactly("mine-4", "mine-3", "mine-2");
        assertThat(slugs(second)).containsExactly("mine-1");
    }

    @Test
    void theStatusFilterAcceptsOneOrSeveralStatuses() throws Exception {
        String a = idOf(submitOk(annToken, submission("filter-a")));
        submitOk(annToken, submission("filter-b"));
        moderate(miaToken, a, "claim").andExpect(status().isOk());

        assertThat(slugs(read(getAs(DASHBOARD + "/submissions?status=PENDING", annToken)))).containsExactly("filter-b");
        assertThat(slugs(read(getAs(DASHBOARD + "/submissions?status=under_review", annToken)))).containsExactly("filter-a");
        assertThat(slugs(read(getAs(DASHBOARD + "/submissions?status=PENDING,UNDER_REVIEW", annToken))))
                .containsExactlyInAnyOrder("filter-a", "filter-b");
        assertThat(slugs(read(getAs(DASHBOARD + "/submissions?status=PUBLISHED", annToken)))).isEmpty();
        getAs(DASHBOARD + "/submissions?status=SHIPPED", annToken).andExpect(status().isBadRequest());
    }

    @Test
    void badPagingIsAClientErrorAndTheSizeIsCapped() throws Exception {
        getAs(DASHBOARD + "/submissions?page=-1", annToken).andExpect(status().isBadRequest());
        getAs(DASHBOARD + "/submissions?size=0", annToken).andExpect(status().isBadRequest());
        getAs(DASHBOARD + "/submissions?size=1000", annToken).andExpect(status().isOk())
                .andExpect(jsonPath("$.pagination.pageSize").value(50));
    }

    @Test
    void eachRowShowsFeedbackForTheContributorButNeverInternalNotes() throws Exception {
        String a = idOf(submitOk(annToken, submission("row-a")));
        String b = idOf(submitOk(annToken, submission("row-b")));
        submitOk(annToken, submission("row-c"));
        moderate(miaToken, a, "claim").andExpect(status().isOk());
        moderate(miaToken, a, "request-changes",
                Map.of("reason", "Please add a dark variant", "note", "internal: smells like plagiarism"))
                .andExpect(status().isOk());
        moderate(miaToken, b, "claim").andExpect(status().isOk());
        moderate(miaToken, b, "approve").andExpect(status().isOk());
        moderate(miaToken, b, "publish").andExpect(status().isOk());

        String body = getAs(DASHBOARD + "/submissions", annToken).andExpect(status().isOk()).andReturn()
                .getResponse().getContentAsString();
        JsonNode rows = read(getAs(DASHBOARD + "/submissions", annToken)).path("data");

        assertThat(body).doesNotContain("plagiarism").doesNotContain("internal:").doesNotContain("note");
        for (JsonNode row : rows) {
            switch (row.path("slug").asText()) {
                case "row-a" -> {
                    assertThat(row.path("status").asText()).isEqualTo("CHANGES_REQUESTED");
                    assertThat(row.path("feedback").asText()).isEqualTo("Please add a dark variant");
                    assertThat(row.path("canEdit").asBoolean()).isTrue();
                    assertThat(row.path("canResubmit").asBoolean()).isTrue();
                }
                case "row-b" -> {
                    assertThat(row.path("status").asText()).isEqualTo("PUBLISHED");
                    assertThat(row.path("publishedSlug").asText()).isEqualTo("row-b");
                    assertThat(row.path("canEdit").asBoolean()).isFalse();
                    assertThat(row.path("canResubmit").asBoolean()).isFalse();
                }
                case "row-c" -> {
                    assertThat(row.path("status").asText()).isEqualTo("PENDING");
                    assertThat(row.path("feedback").isNull() || row.path("feedback").isMissingNode()).isTrue();
                    assertThat(row.path("canEdit").asBoolean()).isTrue();
                    assertThat(row.path("canResubmit").asBoolean()).isFalse();
                    assertThat(row.path("legacy").asBoolean()).isFalse();
                }
                default -> throw new AssertionError("unexpected row " + row);
            }
        }
    }

    @Test
    void aSubmissionBeingReviewedCanNotBeEdited() throws Exception {
        String a = idOf(submitOk(annToken, submission("locked-a")));
        moderate(miaToken, a, "claim").andExpect(status().isOk());

        JsonNode row = read(getAs(DASHBOARD + "/submissions", annToken)).path("data").get(0);

        assertThat(row.path("status").asText()).isEqualTo("UNDER_REVIEW");
        assertThat(row.path("canEdit").asBoolean()).isFalse();
    }

    // ------------------------------------------------------------------ saved components

    @Test
    void savingListingAndRemovingAComponent() throws Exception {
        postAs(FAVORITES + "/cmp-001", annToken, null).andExpect(status().isNoContent());
        postAs(FAVORITES + "/cmp-003", annToken, null).andExpect(status().isNoContent());

        getAs(FAVORITES + "/ids", annToken).andExpect(status().isOk())
                .andExpect(jsonPath("$.ids[0]").value("cmp-003"))   // newest first
                .andExpect(jsonPath("$.ids[1]").value("cmp-001"))
                .andExpect(jsonPath("$.ids", hasSize(2)));
        JsonNode list = read(getAs(FAVORITES, annToken).andExpect(status().isOk())
                .andExpect(jsonPath("$.pagination.totalItems").value(2)));
        assertThat(slugs(list)).containsExactly("glass-card", "primary-button");
        getAs(DASHBOARD + "/overview", annToken).andExpect(jsonPath("$.favorites").value(2));

        deleteAs(FAVORITES + "/cmp-003", annToken).andExpect(status().isNoContent());
        getAs(FAVORITES + "/ids", annToken).andExpect(jsonPath("$.ids", hasSize(1)))
                .andExpect(jsonPath("$.ids[0]").value("cmp-001"));
    }

    @Test
    void savingAndRemovingAreIdempotent() throws Exception {
        for (int i = 0; i < 3; i++) {
            postAs(FAVORITES + "/cmp-002", annToken, null).andExpect(status().isNoContent());
        }
        getAs(FAVORITES + "/ids", annToken).andExpect(jsonPath("$.ids", hasSize(1)));

        for (int i = 0; i < 3; i++) {
            deleteAs(FAVORITES + "/cmp-002", annToken).andExpect(status().isNoContent());
        }
        deleteAs(FAVORITES + "/cmp-005", annToken).andExpect(status().isNoContent());   // never saved
        getAs(FAVORITES + "/ids", annToken).andExpect(jsonPath("$.ids", hasSize(0)));
    }

    @Test
    void twoRequestsSavingTheSameComponentAtOnceLeaveExactlyOneRow() throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(4);
        try {
            List<Future<Integer>> results = new ArrayList<>();
            for (int i = 0; i < 4; i++) {
                results.add(pool.submit(() -> postAs(FAVORITES + "/cmp-004", annToken, null).andReturn()
                        .getResponse().getStatus()));
            }
            for (Future<Integer> result : results) {
                assertThat(result.get(30, TimeUnit.SECONDS)).isEqualTo(204);
            }
        } finally {
            pool.shutdownNow();
        }

        assertThat(favoriteCount(ann)).isEqualTo(1);
    }

    @Test
    void savedComponentsBelongToTheAccountAlone() throws Exception {
        postAs(FAVORITES + "/cmp-001", annToken, null).andExpect(status().isNoContent());

        getAs(FAVORITES + "/ids", bobToken).andExpect(jsonPath("$.ids", hasSize(0)));
        getAs(FAVORITES, bobToken).andExpect(jsonPath("$.pagination.totalItems").value(0));
        deleteAs(FAVORITES + "/cmp-001", bobToken).andExpect(status().isNoContent());   // bob's own (empty) list

        getAs(FAVORITES + "/ids", annToken).andExpect(jsonPath("$.ids", hasSize(1)));
    }

    @Test
    void unknownMalformedAndUnpublishedComponentsCanNotBeSaved() throws Exception {
        postAs(FAVORITES + "/no-such-component", annToken, null).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").value("Component not found"));
        postAs(FAVORITES + "/not.valid", annToken, null).andExpect(status().isNotFound());
        postAs(FAVORITES + "/%20", annToken, null).andExpect(status().isNotFound());
        // a component's slug is not its public id
        postAs(FAVORITES + "/primary-button", annToken, null).andExpect(status().isNotFound());

        Component hidden = components.findByExternalId("cmp-005").orElseThrow();
        hidden.setStatus(ComponentStatus.ARCHIVED);
        components.saveAndFlush(hidden);
        postAs(FAVORITES + "/cmp-005", annToken, null).andExpect(status().isNotFound());

        assertThat(favoriteCount(ann)).isZero();
    }

    @Test
    void aSavedComponentThatIsNoLongerPublicDropsOutOfEveryView() throws Exception {
        postAs(FAVORITES + "/cmp-001", annToken, null).andExpect(status().isNoContent());
        postAs(FAVORITES + "/cmp-002", annToken, null).andExpect(status().isNoContent());
        Component archived = components.findByExternalId("cmp-002").orElseThrow();
        archived.setStatus(ComponentStatus.ARCHIVED);
        components.saveAndFlush(archived);

        getAs(FAVORITES + "/ids", annToken).andExpect(jsonPath("$.ids", hasSize(1)))
                .andExpect(jsonPath("$.ids[0]").value("cmp-001"));
        getAs(FAVORITES, annToken).andExpect(jsonPath("$.pagination.totalItems").value(1))
                .andExpect(jsonPath("$.data", hasSize(1)));
        getAs(DASHBOARD + "/overview", annToken).andExpect(jsonPath("$.favorites").value(1));
    }

    @Test
    void theSavedListIsPaginated() throws Exception {
        for (String id : new String[]{"cmp-001", "cmp-002", "cmp-003"}) {
            postAs(FAVORITES + "/" + id, annToken, null).andExpect(status().isNoContent());
        }

        getAs(FAVORITES + "?size=2", annToken).andExpect(jsonPath("$.data", hasSize(2)))
                .andExpect(jsonPath("$.pagination.hasNextPage").value(true))
                .andExpect(jsonPath("$.pagination.totalItems").value(3));
        getAs(FAVORITES + "?size=2&page=1", annToken).andExpect(jsonPath("$.data", hasSize(1)));
        getAs(FAVORITES + "?page=-1", annToken).andExpect(status().isBadRequest());
        getAs(FAVORITES + "?size=0", annToken).andExpect(status().isBadRequest());
    }

    @Test
    void anUnverifiedAccountCanStillSaveComponentsBecauseThatIsNotAContribution() throws Exception {
        User una = createUser("una", Role.USER, false);
        String token = tokenFor(una);

        postAs(FAVORITES + "/cmp-001", token, null).andExpect(status().isNoContent());
        getAs(DASHBOARD + "/overview", token).andExpect(status().isOk()).andExpect(jsonPath("$.favorites").value(1));
        // ... but it still can not submit
        submit(token, submission("unverified-try")).andExpect(status().isForbidden());
    }

    @Test
    void everyDashboardEndpointNeedsASignedInUser() throws Exception {
        getAs(DASHBOARD + "/overview", null).andExpect(status().isUnauthorized());
        getAs(DASHBOARD + "/submissions", null).andExpect(status().isUnauthorized());
        getAs(FAVORITES, null).andExpect(status().isUnauthorized());
        getAs(FAVORITES + "/ids", null).andExpect(status().isUnauthorized());
        postAs(FAVORITES + "/cmp-001", null, null).andExpect(status().isUnauthorized());
        deleteAs(FAVORITES + "/cmp-001", null).andExpect(status().isUnauthorized());
    }

    private long favoriteCount(User user) {
        return favoritesRepository.countByUser_Id(user.getId());
    }
}
