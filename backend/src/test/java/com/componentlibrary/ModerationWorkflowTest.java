package com.componentlibrary;

import com.componentlibrary.entity.Role;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.startsWith;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** The moderator's side: access, the queue, the status machine, rejection, publishing, visibility and versioning. */
class ModerationWorkflowTest extends SubmissionSupport {

    private static final String INTERNAL_NOTE = "Looks fine, internal only: checked contrast";

    private String adaToken;
    private String miaToken;       // MODERATOR
    private String rootToken;      // ADMIN
    private String bobToken;       // plain USER

    @BeforeEach
    void people() {
        adaToken = tokenFor(member("ada"));
        miaToken = tokenFor(moderator("mia"));
        rootToken = tokenFor(administrator("root-user"));
        bobToken = tokenFor(member("bob"));
    }

    // ---------------------------------------------------------------- access

    @Test
    void moderationIsOpenToModeratorsAndAdministratorsOnly() throws Exception {
        String id = idOf(submitOk(adaToken, submission("access-check")));

        for (String path : new String[]{MODERATION, MODERATION + "/counts", MODERATION + "/" + id}) {
            getAs(path, null).andExpect(status().isUnauthorized());
            getAs(path, "not-a-token").andExpect(status().isUnauthorized());
            getAs(path, bobToken).andExpect(status().isForbidden());
            getAs(path, adaToken).andExpect(status().isForbidden());      // not even the contributor
            getAs(path, miaToken).andExpect(status().isOk());
            getAs(path, rootToken).andExpect(status().isOk());
        }
        for (String action : new String[]{"claim", "approve", "reject", "request-changes", "publish"}) {
            moderate(null, id, action).andExpect(status().isUnauthorized());
            moderate(bobToken, id, action, reason("a perfectly good reason")).andExpect(status().isForbidden());
        }
        getAs(MODERATION + "/" + id, miaToken).andExpect(jsonPath("$.status").value("PENDING"));   // nothing happened
    }

    @Test
    void theSharedSecretsOfEarlierPhasesOpenNothing() throws Exception {
        mvc.perform(get(MODERATION).header("X-Moderator-Token", "test-moderator-token-0123456789-abcdefghij"))
                .andExpect(status().isUnauthorized());
        mvc.perform(get(MODERATION).header("X-Admin-Token", "test-token")).andExpect(status().isUnauthorized());
        mvc.perform(get(MODERATION).header("X-Moderator-Token", "x").header("Authorization", "Bearer " + bobToken))
                .andExpect(status().isForbidden());
    }

    @Test
    void moderationActionsRejectOversizedBodiesBeforeReadingThem() throws Exception {
        String id = idOf(submitOk(adaToken, submission("big-body")));

        postAs(MODERATION + "/" + id + "/claim", miaToken, "{\"note\":\"" + "x".repeat(70_000) + "\"}")
                .andExpect(status().isPayloadTooLarge());
        // below the size limit but over the 1000 character rule for notes: an ordinary validation error
        postAs(MODERATION + "/" + id + "/claim", miaToken, "{\"note\":\"" + "x".repeat(20_000) + "\"}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem("note: at most 1000 characters")));
        getAs(MODERATION + "/" + id, miaToken).andExpect(jsonPath("$.status").value("PENDING"));
    }

    // ---------------------------------------------------------------- queue

    @Test
    void queueIsPaginatedFilteredAndSearchedInTheDatabase() throws Exception {
        submitOk(adaToken, submission("queue-alpha"));
        submitOk(adaToken, submission("queue-beta"));
        ObjectNode other = submission("queue-gamma");
        other.put("category", "Cards");
        submitOk(bobToken, other);

        getAs(MODERATION + "?size=2", miaToken)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(2)))
                .andExpect(jsonPath("$.pagination.totalItems").value(3))
                .andExpect(jsonPath("$.pagination.totalPages").value(2))
                .andExpect(jsonPath("$.pagination.hasNextPage").value(true))
                .andExpect(jsonPath("$.data[0].code").doesNotExist());      // lightweight rows: no code
        getAs(MODERATION + "?category=Cards", miaToken)
                .andExpect(jsonPath("$.pagination.totalItems").value(1))
                .andExpect(jsonPath("$.data[0].slug").value("queue-gamma"))
                .andExpect(jsonPath("$.data[0].submittedBy").value("bob"))
                .andExpect(jsonPath("$.data[0].legacy").value(false));
        getAs(MODERATION + "?search=beta", miaToken).andExpect(jsonPath("$.pagination.totalItems").value(1));
        getAs(MODERATION + "?status=APPROVED", miaToken).andExpect(jsonPath("$.pagination.totalItems").value(0));
        getAs(MODERATION + "?status=PENDING,APPROVED", miaToken).andExpect(jsonPath("$.pagination.totalItems").value(3));
        getAs(MODERATION + "?sort=name&direction=asc", miaToken).andExpect(jsonPath("$.data[0].slug").value("queue-alpha"));
        getAs(MODERATION + "?status=NOPE", miaToken).andExpect(status().isBadRequest());
        getAs(MODERATION + "?sort=password", miaToken).andExpect(status().isBadRequest());
        getAs(MODERATION + "/counts", miaToken)
                .andExpect(jsonPath("$.byStatus.PENDING").value(3))
                .andExpect(jsonPath("$.byStatus.CHANGES_REQUESTED").value(0))
                .andExpect(jsonPath("$.total").value(3));
    }

    // ---------------------------------------------------------------- the full journey

    @Test
    void submitReviewApprovePublishAndItAppearsPublicly() throws Exception {
        // 1. submit, 2. not public
        String id = idOf(submitOk(adaToken, submission("journey-one")));
        mvc.perform(get(API + "/components/journey-one")).andExpect(status().isNotFound());

        // 3. the contributor can follow it
        getAs(SUBMISSIONS + "/" + id + "/status", adaToken).andExpect(jsonPath("$.status").value("PENDING"));

        // 4-5. the moderator sees it, with code, contributor info and no validation problems
        getAs(MODERATION + "/" + id, miaToken)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.publiclyVisible").value(false))
                .andExpect(jsonPath("$.validationProblems", hasSize(0)))
                .andExpect(jsonPath("$.code.css").value(".journey-one{color:red}"))
                .andExpect(jsonPath("$.history", hasSize(1)))
                .andExpect(jsonPath("$.contributor.username").value("ada"))
                .andExpect(jsonPath("$.contributor.fullName").value("Ada Tester"))
                .andExpect(jsonPath("$.contributor.submissions").value(1))
                .andExpect(jsonPath("$.contributor.published").value(0))
                .andExpect(jsonPath("$.contributor.email").doesNotExist())
                .andExpect(jsonPath("$.ownSubmission").value(false))
                .andExpect(jsonPath("$.claimedByMe").value(false));

        // 6. claim, approve; still not public
        moderate(miaToken, id, "claim").andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UNDER_REVIEW"))
                .andExpect(jsonPath("$.claimedBy").value("moderator:mia"))
                .andExpect(jsonPath("$.claimedByMe").value(true));
        moderate(miaToken, id, "approve", "{\"note\":\"" + INTERNAL_NOTE + "\"}").andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("APPROVED"));
        mvc.perform(get(API + "/components/journey-one")).andExpect(status().isNotFound());
        mvc.perform(get(API + "/components").param("search", "journey-one"))
                .andExpect(jsonPath("$.pagination.totalItems").value(0));

        // 7. publish
        moderate(miaToken, id, "publish").andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PUBLISHED"))
                .andExpect(jsonPath("$.componentSlug").value("journey-one"))
                .andExpect(jsonPath("$.version").value("1.0.0"));

        // 8. public Explore and 9. detail page
        mvc.perform(get(API + "/components").param("search", "journey-one"))
                .andExpect(jsonPath("$.pagination.totalItems").value(1))
                .andExpect(jsonPath("$.data[0].author").value("Ada Tester"));
        mvc.perform(get(API + "/components/journey-one"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Community journey-one"))
                .andExpect(jsonPath("$.version").value("1.0.0"))
                .andExpect(jsonPath("$.tags[0]").value("community"))
                .andExpect(jsonPath("$.code.html").value("<p class=\"journey-one\">hello</p>"));
        mvc.perform(get(API + "/categories/forms")).andExpect(jsonPath("$.count").value(1));

        // 10. version history
        mvc.perform(get(API + "/components/journey-one/versions"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].version").value("1.0.0"))
                .andExpect(jsonPath("$[0].current").value(true))
                .andExpect(jsonPath("$[0].code").doesNotExist());
        mvc.perform(get(API + "/components/journey-one/versions/1.0.0"))
                .andExpect(jsonPath("$.code.css").value(".journey-one{color:red}"));

        // the contributor sees PUBLISHED but never the internal note or the moderator
        getAs(SUBMISSIONS + "/" + id + "/status", adaToken)
                .andExpect(jsonPath("$.status").value("PUBLISHED"))
                .andExpect(jsonPath("$.publishedSlug").value("journey-one"));
        String publicHistory = getAs(SUBMISSIONS + "/" + id + "/history", adaToken)
                .andExpect(jsonPath("$", hasSize(4))).andReturn().getResponse().getContentAsString();
        assertFalse(publicHistory.contains("internal only"));
        assertFalse(publicHistory.contains("mia"));
        // the moderator sees the note and who acted
        getAs(MODERATION + "/" + id, miaToken)
                .andExpect(jsonPath("$.publiclyVisible").value(true))
                .andExpect(jsonPath("$.contributor.published").value(1))
                .andExpect(jsonPath("$.history[*].feedback", hasItem(INTERNAL_NOTE)))
                .andExpect(jsonPath("$.history[2].changedBy").value("moderator:mia"));
    }

    @Test
    void rejectionNeedsAReasonAndTheContributorSeesIt() throws Exception {
        String id = idOf(submitOk(adaToken, submission("to-reject")));

        moderate(miaToken, id, "reject", "{\"reason\":\"not under review yet\"}").andExpect(status().isConflict());
        moderate(miaToken, id, "claim").andExpect(status().isOk());
        moderate(miaToken, id, "reject", "{}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details[0]", containsString("reason")));
        moderate(miaToken, id, "reject", "{\"reason\":\"no\"}").andExpect(status().isBadRequest());
        moderate(miaToken, id, "reject", "{\"reason\":\"The preview does not render on mobile widths.\"}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("REJECTED"))
                .andExpect(jsonPath("$.rejectionReason").value("The preview does not render on mobile widths."));

        getAs(SUBMISSIONS + "/" + id + "/status", adaToken)
                .andExpect(jsonPath("$.status").value("REJECTED"))
                .andExpect(jsonPath("$.rejectionReason").value("The preview does not render on mobile widths."));
        getAs(SUBMISSIONS + "/" + id + "/history", adaToken)
                .andExpect(jsonPath("$[2].feedback").value("The preview does not render on mobile widths."));

        // a rejected submission can never be published, and its slug is free again
        moderate(miaToken, id, "publish").andExpect(status().isConflict());
        moderate(miaToken, id, "approve").andExpect(status().isConflict());
        mvc.perform(get(API + "/components/to-reject")).andExpect(status().isNotFound());
        ObjectNode retry = submission("to-reject");
        ((ObjectNode) retry.get("code")).put("css", ".to-reject{color:blue}");
        submitOk(adaToken, retry);
    }

    @Test
    void illegalTransitionsAreRefused() throws Exception {
        String id = idOf(submitOk(adaToken, submission("order-matters")));
        moderate(miaToken, id, "approve").andExpect(status().isConflict())          // PENDING cannot be approved
                .andExpect(jsonPath("$.message").value("A submission that is PENDING cannot become APPROVED"));
        moderate(miaToken, id, "publish").andExpect(status().isConflict());          // nor published
        moderate(miaToken, id, "claim").andExpect(status().isOk());
        moderate(miaToken, id, "claim").andExpect(status().isConflict());            // not twice
        moderate(miaToken, id, "publish").andExpect(status().isConflict());          // UNDER_REVIEW cannot be published
        moderate(miaToken, id, "approve").andExpect(status().isOk());
        moderate(miaToken, id, "reject", "{\"reason\":\"too late now\"}").andExpect(status().isConflict()); // APPROVED cannot be rejected
        moderate(miaToken, id, "request-changes", "{\"reason\":\"too late now\"}").andExpect(status().isConflict());
        mvc.perform(get(API + "/components/order-matters")).andExpect(status().isNotFound());
        moderate(miaToken, id, "publish").andExpect(status().isOk());
        moderate(miaToken, id, "publish").andExpect(status().isConflict());          // no double publishing
        moderate(miaToken, "not-a-uuid", "claim").andExpect(status().isNotFound());
        moderate(miaToken, "00000000-0000-0000-0000-000000000000", "claim").andExpect(status().isNotFound());
    }

    // ---------------------------------------------------------------- publishing failures

    @Test
    void publishFailsCleanlyWhenTheSlugWasTakenAfterApproval() throws Exception {
        String id = idOf(submitOk(adaToken, submission("race-slug")));
        moderate(miaToken, id, "claim").andExpect(status().isOk());
        moderate(miaToken, id, "approve").andExpect(status().isOk());

        // Another route (admin import) publishes the same slug in the meantime.
        ObjectNode item = json.createObjectNode();
        item.put("slug", "race-slug").put("name", "Admin version").put("category", "Forms")
                .put("description", "Imported directly by an administrator in the test.").put("license", "MIT")
                .put("previewType", "card");
        item.putArray("frameworks").add("HTML");
        item.putArray("tags").add("x");
        item.putObject("code").put("html", "<p>admin</p>");
        ObjectNode root = json.createObjectNode().put("format", "devlayers-components").put("version", 1);
        root.putArray("components").add(item);
        mvc.perform(post(API + "/admin/components/import").header("X-Admin-Token", "test-token")
                .contentType("application/json").content(json.writeValueAsString(root))).andExpect(status().isOk());

        moderate(miaToken, id, "publish").andExpect(status().isConflict())
                .andExpect(jsonPath("$.message", containsString("already exists")));

        // the submission is still APPROVED (retryable), the public component is untouched, the failure is on record
        getAs(MODERATION + "/" + id, miaToken)
                .andExpect(jsonPath("$.status").value("APPROVED"))
                .andExpect(jsonPath("$.publiclyVisible").value(false))
                .andExpect(jsonPath("$.history[*].feedback", hasItem(startsWith("Publish failed and was rolled back"))));
        mvc.perform(get(API + "/components/race-slug")).andExpect(jsonPath("$.name").value("Admin version"));
        // and the contributor is not shown the internal failure
        String contributorView = getAs(SUBMISSIONS + "/" + id + "/history", adaToken).andReturn().getResponse().getContentAsString();
        assertFalse(contributorView.contains("rolled back"));
        assertEquals(1, audits("SUBMISSION_PUBLISH_FAILED").size());
    }

    // ---------------------------------------------------------------- versions

    @Test
    void anUpdateCreatesANewVersionAndKeepsTheOldCode() throws Exception {
        // the seeded component already has 1.0.0
        mvc.perform(get(API + "/components/glass-card/versions"))
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].version").value("1.0.0"))
                .andExpect(jsonPath("$[0].current").value(true));
        String originalCss = mvc.perform(get(API + "/components/glass-card/versions/1.0.0")).andReturn()
                .getResponse().getContentAsString();

        ObjectNode update = submission("glass-card");
        update.put("name", "Glass Card");
        update.put("category", "Cards");
        update.put("updatesSlug", "glass-card");
        update.put("versionBump", "minor");
        update.put("versionDescription", "Softer shadow and a hover state");
        ((ObjectNode) update.get("code")).put("html", "<div class=\"glass\">v2</div>").put("css", ".glass{opacity:.9}");
        String id = idOf(submitOk(adaToken, update));

        // an update does not touch the public component until it is published
        mvc.perform(get(API + "/components/glass-card")).andExpect(jsonPath("$.version").value("1.0.0"));

        moderate(miaToken, id, "claim").andExpect(status().isOk());
        moderate(miaToken, id, "approve").andExpect(status().isOk());
        moderate(miaToken, id, "publish").andExpect(status().isOk()).andExpect(jsonPath("$.version").value("1.1.0"));

        mvc.perform(get(API + "/components/glass-card"))
                .andExpect(jsonPath("$.version").value("1.1.0"))
                .andExpect(jsonPath("$.code.html").value("<div class=\"glass\">v2</div>"))
                .andExpect(jsonPath("$.author").value("DevLayers"));         // original author is kept
        mvc.perform(get(API + "/components/glass-card/versions"))
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[0].version").value("1.1.0"))
                .andExpect(jsonPath("$[0].current").value(true))
                .andExpect(jsonPath("$[0].description").value("Softer shadow and a hover state"))
                .andExpect(jsonPath("$[1].version").value("1.0.0"))
                .andExpect(jsonPath("$[1].current").value(false));
        // the old version still has its original code
        String after = mvc.perform(get(API + "/components/glass-card/versions/1.0.0")).andReturn()
                .getResponse().getContentAsString();
        assertEquals(originalCss.replace("\"current\":true", "\"current\":false"), after);
        mvc.perform(get(API + "/components/glass-card/versions/1.1.0")).andExpect(jsonPath("$.code.css").value(".glass{opacity:.9}"));
        mvc.perform(get(API + "/components/glass-card/versions/9.9.9")).andExpect(status().isNotFound());
        mvc.perform(get(API + "/components/glass-card/versions/latest")).andExpect(status().isBadRequest());
    }

    @Test
    void anUpdateMustTargetAPublishedComponentAndChangeSomething() throws Exception {
        ObjectNode missing = submission("ghost-component");
        missing.put("updatesSlug", "ghost-component").put("versionDescription", "does not exist yet");
        submit(adaToken, missing).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details[0]", containsString("no published component")));

        ObjectNode noDescription = submission("glass-card");
        noDescription.put("updatesSlug", "glass-card");
        submit(adaToken, noDescription).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem("versionDescription is required when proposing an update")));

        ObjectNode stray = submission("stray-bump");
        stray.put("versionBump", "major");
        submit(adaToken, stray).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem("versionBump can only be used together with updatesSlug")));
    }

    @Test
    void aModeratorAccountCanAlsoContributeAndItsRoleIsNotTreatedSpecially() throws Exception {
        // moderators are verified accounts like any other: their own submissions still need someone else's review
        String id = idOf(submitOk(miaToken, submission("by-a-moderator")));

        getAs(SUBMISSIONS + "/" + id + "/status", miaToken).andExpect(jsonPath("$.status").value("PENDING"));
        assertEquals(Role.MODERATOR, users.findByUsername("mia").orElseThrow().getRole());
    }
}
