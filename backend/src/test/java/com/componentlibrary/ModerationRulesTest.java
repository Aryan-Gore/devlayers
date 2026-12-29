package com.componentlibrary;

import com.componentlibrary.entity.AccountStatus;
import com.componentlibrary.entity.AuditLog;
import com.componentlibrary.entity.ComponentSubmission;
import com.componentlibrary.entity.Role;
import com.componentlibrary.entity.SubmissionHistory;
import com.componentlibrary.entity.User;
import com.componentlibrary.repository.SubmissionHistoryRepository;
import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.fail;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Who may act on a submission: self-review, the moderator who holds a review, role changes, and the audit trail. */
class ModerationRulesTest extends SubmissionSupport {

    @Autowired SubmissionHistoryRepository historyRepository;

    private User ada;
    private User mia;
    private User max;
    private User root;
    private String adaToken;
    private String miaToken;
    private String maxToken;
    private String rootToken;

    @BeforeEach
    void people() {
        ada = member("ada");
        mia = moderator("mia");
        max = moderator("max");
        root = administrator("root-user");
        adaToken = tokenFor(ada);
        miaToken = tokenFor(mia);
        maxToken = tokenFor(max);
        rootToken = tokenFor(root);
    }

    // ---------------------------------------------------------------- self review

    @Test
    void aModeratorCannotReviewTheirOwnSubmissionButAnotherModeratorCan() throws Exception {
        String id = idOf(submitOk(miaToken, submission("mia-made-this")));

        getAs(MODERATION + "/" + id, miaToken).andExpect(jsonPath("$.ownSubmission").value(true));
        moderate(miaToken, id, "claim").andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message", containsString("cannot review your own submission")));
        getAs(MODERATION + "/" + id, maxToken).andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.ownSubmission").value(false));
        moderate(maxToken, id, "claim").andExpect(status().isOk());
        moderate(maxToken, id, "approve").andExpect(status().isOk());
        // nor may the author publish it after someone else approved it
        moderate(miaToken, id, "publish").andExpect(status().isForbidden());
        moderate(maxToken, id, "publish").andExpect(status().isOk());
    }

    @Test
    void anAdministratorMayReviewTheirOwnWorkAndEveryStepIsAudited() throws Exception {
        String id = idOf(submitOk(rootToken, submission("admin-made-this")));

        moderate(rootToken, id, "claim").andExpect(status().isOk());
        moderate(rootToken, id, "approve").andExpect(status().isOk());
        moderate(rootToken, id, "publish").andExpect(status().isOk());

        assertThat(audits("SUBMISSION_CLAIM")).hasSize(1);
        assertThat(audits("SUBMISSION_APPROVE")).hasSize(1);
        assertThat(audits("SUBMISSION_PUBLISH")).hasSize(1);
        assertThat(audits("SUBMISSION_CLAIM").get(0).getActorUserId()).isEqualTo(root.getId());
    }

    // ---------------------------------------------------------------- who holds the review

    @Test
    void onceClaimedOnlyTheHolderOrAnAdministratorDecides() throws Exception {
        String id = idOf(submitOk(adaToken, submission("held-review")));
        moderate(miaToken, id, "claim").andExpect(status().isOk());

        getAs(MODERATION + "/" + id, maxToken).andExpect(jsonPath("$.claimedBy").value("moderator:mia"))
                .andExpect(jsonPath("$.claimedByMe").value(false));
        moderate(maxToken, id, "approve").andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message", containsString("being reviewed by moderator:mia")));
        moderate(maxToken, id, "reject", reason("I would like to reject this one.")).andExpect(status().isForbidden());
        moderate(maxToken, id, "request-changes", reason("I would like changes to this one.")).andExpect(status().isForbidden());
        getAs(MODERATION + "/" + id, miaToken).andExpect(jsonPath("$.status").value("UNDER_REVIEW"));

        // an administrator can take over
        moderate(rootToken, id, "approve").andExpect(status().isOk());
        // and once it is approved, publishing is not tied to the reviewer
        moderate(maxToken, id, "publish").andExpect(status().isOk());
    }

    @Test
    void twoModeratorsCannotClaimTheSameSubmissionAtOnce() throws Exception {
        String id = idOf(submitOk(adaToken, submission("claim-race")));
        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch go = new CountDownLatch(1);
        List<Future<Integer>> outcomes = new ArrayList<>();
        try {
            for (String token : new String[]{miaToken, maxToken}) {
                outcomes.add(pool.submit(() -> {
                    go.await();
                    return moderate(token, id, "claim").andReturn().getResponse().getStatus();
                }));
            }
            go.countDown();
            int claimed = 0;
            int conflicts = 0;
            for (Future<Integer> outcome : outcomes) {
                int code = outcome.get(60, TimeUnit.SECONDS);
                if (code == 200) {
                    claimed++;
                } else if (code == 409) {
                    conflicts++;
                } else {
                    fail("a concurrent claim answered " + code + " (expected 200 or 409)");
                }
            }
            assertThat(claimed).as("claims that succeeded").isEqualTo(1);
            assertThat(conflicts).as("claims that were refused").isEqualTo(1);
        } finally {
            pool.shutdownNow();
        }
        assertThat(audits("SUBMISSION_CLAIM")).hasSize(1);
    }

    // ---------------------------------------------------------------- role and status take effect at once

    @Test
    void aDemotedModeratorLosesAccessWithTheSameToken() throws Exception {
        getAs(MODERATION, miaToken).andExpect(status().isOk());

        User demoted = reload(mia);
        demoted.setRole(Role.USER);
        users.saveAndFlush(demoted);

        getAs(MODERATION, miaToken).andExpect(status().isForbidden());
        getAs(AUTH + "/me", miaToken).andExpect(status().isOk()).andExpect(jsonPath("$.role").value("USER"));
    }

    @Test
    void aSuspendedModeratorIsLockedOutWithTheSameToken() throws Exception {
        getAs(MODERATION, miaToken).andExpect(status().isOk());

        User suspended = reload(mia);
        suspended.setAccountStatus(AccountStatus.SUSPENDED);
        users.saveAndFlush(suspended);

        getAs(MODERATION, miaToken).andExpect(status().isUnauthorized());
        getAs(AUTH + "/me", miaToken).andExpect(status().isUnauthorized());
    }

    @Test
    void aPromotedUserGainsAccessWithTheSameToken() throws Exception {
        String bobToken = tokenFor(member("bob"));
        getAs(MODERATION, bobToken).andExpect(status().isForbidden());

        User promoted = reload(users.findByUsername("bob").orElseThrow());
        promoted.setRole(Role.MODERATOR);
        users.saveAndFlush(promoted);

        getAs(MODERATION, bobToken).andExpect(status().isOk());
        getAs(API + "/admin/users", bobToken).andExpect(status().isForbidden());     // moderators never reach admin
    }

    // ---------------------------------------------------------------- the record

    @Test
    void everyStepRecordsWhoDidItInTheHistoryAndTheAuditLog() throws Exception {
        String id = idOf(submitOk(adaToken, submission("on-record")));
        moderate(miaToken, id, "claim").andExpect(status().isOk());
        moderate(miaToken, id, "request-changes", reason("Please add a visible focus style.")).andExpect(status().isOk());
        postAs(SUBMISSIONS + "/" + id + "/resubmit", adaToken, null).andExpect(status().isOk());
        moderate(maxToken, id, "claim").andExpect(status().isOk());
        moderate(maxToken, id, "approve").andExpect(status().isOk());
        moderate(rootToken, id, "publish").andExpect(status().isOk());

        ComponentSubmission stored = submissionRepository.findByPublicId(id).orElseThrow();
        List<SubmissionHistory> rows = historyRepository.findBySubmission_IdOrderByIdAsc(stored.getId());
        assertThat(rows).extracting(SubmissionHistory::getChangedBy).containsExactly(
                "user:ada", "moderator:mia", "moderator:mia", "user:ada", "moderator:max", "moderator:max", "admin:root-user");
        assertThat(rows).extracting(SubmissionHistory::getActorUserId).containsExactly(
                ada.getId(), mia.getId(), mia.getId(), ada.getId(), max.getId(), max.getId(), root.getId());
        assertThat(rows).extracting(row -> row.getNewStatus().name()).containsExactly(
                "PENDING", "UNDER_REVIEW", "CHANGES_REQUESTED", "PENDING", "UNDER_REVIEW", "APPROVED", "PUBLISHED");

        for (String action : new String[]{"SUBMISSION_CREATED", "SUBMISSION_CLAIM", "SUBMISSION_REQUEST_CHANGES",
                "SUBMISSION_RESUBMITTED", "SUBMISSION_APPROVE", "SUBMISSION_PUBLISH"}) {
            assertThat(audits(action)).as(action).isNotEmpty();
            assertThat(audits(action)).allSatisfy(entry -> assertThat(entry.getEntityId()).isEqualTo(id));
        }
        assertThat(audits("SUBMISSION_CLAIM")).extracting(AuditLog::getActorUserId).containsExactlyInAnyOrder(mia.getId(), max.getId());
    }

    @Test
    void theContributorNeverSeesInternalNotesOrWhoTheModeratorIs() throws Exception {
        String id = idOf(submitOk(adaToken, submission("private-notes")));
        moderate(miaToken, id, "claim", "{\"note\":\"INTERNAL-CLAIM-NOTE\"}").andExpect(status().isOk());
        moderate(miaToken, id, "approve", "{\"note\":\"INTERNAL-APPROVE-NOTE\"}").andExpect(status().isOk());

        for (String path : new String[]{"", "/status", "/history"}) {
            String body = getAs(SUBMISSIONS + "/" + id + path, adaToken).andExpect(status().isOk())
                    .andReturn().getResponse().getContentAsString();
            assertThat(body).doesNotContain("INTERNAL-").doesNotContain("moderator:").doesNotContain("claimedBy");
        }
    }

    @Test
    void legacySubmissionsAreFlaggedAndCanStillBeReviewed() throws Exception {
        String id = idOf(submitOk(adaToken, submission("old-style")));
        ComponentSubmission stored = submissionRepository.findByPublicId(id).orElseThrow();
        stored.setOwner(null);
        stored.setLegacyUnclaimed(true);
        submissionRepository.saveAndFlush(stored);

        getAs(MODERATION + "?search=old-style", miaToken)
                .andExpect(jsonPath("$.data[0].legacy").value(true))
                .andExpect(jsonPath("$.data[0].submittedBy").doesNotExist());
        JsonNode detail = read(getAs(MODERATION + "/" + id, miaToken).andExpect(status().isOk()));
        assertThat(detail.has("contributor")).isFalse();
        assertThat(detail.path("legacy").asBoolean()).isTrue();
        moderate(miaToken, id, "claim").andExpect(status().isOk());
        moderate(miaToken, id, "approve").andExpect(status().isOk());
    }
}
