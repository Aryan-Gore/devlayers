package com.componentlibrary;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Editing a submission, asking for changes, resubmitting: only the owner edits, and only while it is editable. */
class SubmissionEditFlowTest extends SubmissionSupport {

    private String adaToken;
    private String bobToken;
    private String miaToken;
    private String maxToken;

    @BeforeEach
    void people() {
        adaToken = tokenFor(member("ada"));
        bobToken = tokenFor(member("bob"));
        miaToken = tokenFor(moderator("mia"));
        maxToken = tokenFor(moderator("max"));
    }

    private ObjectNode edited(String slug) {
        ObjectNode edit = submission(slug);
        edit.put("name", "Edited " + slug);
        edit.put("description", "A different description that is long enough to be accepted by the validator.");
        ((ObjectNode) edit.get("code")).put("html", "<p class=\"" + slug + "\">changed</p>");
        return edit;
    }

    @Test
    void theOwnerCanEditWhileItIsStillPending() throws Exception {
        String id = idOf(submitOk(adaToken, submission("edit-me")));

        putAs(SUBMISSIONS + "/" + id, adaToken, edited("edit-me")).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.name").value("Edited edit-me"))
                .andExpect(jsonPath("$.code.html").value("<p class=\"edit-me\">changed</p>"));

        assertEquals(1, audits("SUBMISSION_EDITED").size());
        getAs(MODERATION + "/" + id, miaToken).andExpect(jsonPath("$.name").value("Edited edit-me"))
                .andExpect(jsonPath("$.code.html").value("<p class=\"edit-me\">changed</p>"));
    }

    @Test
    void savingTheSameContentAgainIsNotAConflictWithItself() throws Exception {
        String id = idOf(submitOk(adaToken, submission("same-again")));

        putAs(SUBMISSIONS + "/" + id, adaToken, submission("same-again")).andExpect(status().isOk());
    }

    @Test
    void theSlugAndTheUpdateTargetCannotBeChanged() throws Exception {
        String id = idOf(submitOk(adaToken, submission("keep-slug")));

        ObjectNode otherSlug = edited("keep-slug");
        otherSlug.put("slug", "another-slug");
        putAs(SUBMISSIONS + "/" + id, adaToken, otherSlug).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem("slug: cannot be changed after the submission was created")));

        ObjectNode retarget = edited("keep-slug");
        retarget.put("updatesSlug", "glass-card");
        putAs(SUBMISSIONS + "/" + id, adaToken, retarget).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem("updatesSlug: cannot be changed after the submission was created")));
    }

    @Test
    void editsAreValidatedLikeNewSubmissions() throws Exception {
        String id = idOf(submitOk(adaToken, submission("check-edit")));

        ObjectNode bad = edited("check-edit");
        bad.putArray("frameworks").add("HTML").add("Cobol");
        putAs(SUBMISSIONS + "/" + id, adaToken, bad).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem("framework 'Cobol' is not supported")));
        getAs(SUBMISSIONS + "/" + id, adaToken).andExpect(jsonPath("$.name").value("Community check-edit"));   // unchanged
    }

    @Test
    void anEditCannotDuplicateAnotherSubmissionsCode() throws Exception {
        String adaId = idOf(submitOk(adaToken, submission("dup-a")));
        submitOk(bobToken, submission("dup-b"));

        ObjectNode copy = submission("dup-a");
        ((ObjectNode) copy.get("code")).put("html", "<p class=\"dup-b\">hello</p>").put("css", ".dup-b{color:red}");
        putAs(SUBMISSIONS + "/" + adaId, adaToken, copy).andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("Identical code has already been submitted."));
    }

    @Test
    void nobodyButTheOwnerCanEditOrResubmit() throws Exception {
        String id = idOf(submitOk(adaToken, submission("not-yours")));

        putAs(SUBMISSIONS + "/" + id, bobToken, edited("not-yours")).andExpect(status().isNotFound());
        putAs(SUBMISSIONS + "/" + id, miaToken, edited("not-yours")).andExpect(status().isNotFound());
        putAs(SUBMISSIONS + "/" + id, null, edited("not-yours")).andExpect(status().isUnauthorized());
        postAs(SUBMISSIONS + "/" + id + "/resubmit", bobToken, null).andExpect(status().isNotFound());
        postAs(SUBMISSIONS + "/" + id + "/resubmit", null, null).andExpect(status().isUnauthorized());
        getAs(SUBMISSIONS + "/" + id, adaToken).andExpect(jsonPath("$.name").value("Community not-yours"));
    }

    @Test
    void editingStopsOnceAModeratorHoldsTheReview() throws Exception {
        String id = idOf(submitOk(adaToken, submission("being-reviewed")));
        moderate(miaToken, id, "claim").andExpect(status().isOk());

        putAs(SUBMISSIONS + "/" + id, adaToken, edited("being-reviewed")).andExpect(status().isConflict())
                .andExpect(jsonPath("$.message", containsString("can no longer be edited")));
        getAs(SUBMISSIONS + "/" + id + "/status", adaToken)
                .andExpect(jsonPath("$.status").value("UNDER_REVIEW"))
                .andExpect(jsonPath("$.canEdit").value(false))
                .andExpect(jsonPath("$.canResubmit").value(false));
    }

    @Test
    void aRejectedSubmissionCannotBeEditedButItsSlugIsFreeForANewOne() throws Exception {
        String id = idOf(submitOk(adaToken, submission("turned-down")));
        moderate(miaToken, id, "claim").andExpect(status().isOk());
        moderate(miaToken, id, "reject", reason("The preview does not render on narrow screens.")).andExpect(status().isOk());

        putAs(SUBMISSIONS + "/" + id, adaToken, edited("turned-down")).andExpect(status().isConflict());
        getAs(SUBMISSIONS + "/" + id + "/status", adaToken)
                .andExpect(jsonPath("$.status").value("REJECTED"))
                .andExpect(jsonPath("$.feedback").value("The preview does not render on narrow screens."))
                .andExpect(jsonPath("$.rejectionReason").value("The preview does not render on narrow screens."));
        submitOk(adaToken, edited("turned-down"));    // the slug is free again
    }

    @Test
    void theChangesRequestedJourneyEndsWithAPublishedComponent() throws Exception {
        String id = idOf(submitOk(adaToken, submission("rework-me")));
        moderate(miaToken, id, "claim").andExpect(status().isOk());

        // asking for changes needs a message for the contributor
        moderate(miaToken, id, "request-changes", "{}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details[0]", containsString("reason")));
        moderate(miaToken, id, "request-changes", reason("Please add a hover state and a visible focus ring."))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("CHANGES_REQUESTED"));

        // the contributor sees what to change, and may edit and resubmit; it is not a rejection
        getAs(SUBMISSIONS + "/" + id + "/status", adaToken)
                .andExpect(jsonPath("$.status").value("CHANGES_REQUESTED"))
                .andExpect(jsonPath("$.feedback").value("Please add a hover state and a visible focus ring."))
                .andExpect(jsonPath("$.rejectionReason").doesNotExist())
                .andExpect(jsonPath("$.canEdit").value(true))
                .andExpect(jsonPath("$.canResubmit").value(true));
        getAs(SUBMISSIONS + "/" + id + "/history", adaToken)
                .andExpect(jsonPath("$[*].feedback", hasItem("Please add a hover state and a visible focus ring.")));

        // editing keeps it in CHANGES_REQUESTED until the contributor says it is ready
        ObjectNode fixed = submission("rework-me");
        ((ObjectNode) fixed.get("code")).put("css", ".rework-me{color:red}.rework-me:hover{color:blue}.rework-me:focus-visible{outline:2px solid}");
        putAs(SUBMISSIONS + "/" + id, adaToken, fixed).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CHANGES_REQUESTED"));

        postAs(SUBMISSIONS + "/" + id + "/resubmit", adaToken, null).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.feedback").doesNotExist())
                .andExpect(jsonPath("$.canResubmit").value(false));

        // back in the queue, free for ANY moderator; a different one finishes the job
        getAs(MODERATION + "/" + id, maxToken).andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.claimedBy").doesNotExist());
        moderate(maxToken, id, "claim").andExpect(status().isOk());
        moderate(maxToken, id, "approve").andExpect(status().isOk());
        moderate(maxToken, id, "publish").andExpect(status().isOk()).andExpect(jsonPath("$.status").value("PUBLISHED"));
        mvc.perform(get(API + "/components/rework-me")).andExpect(status().isOk())
                .andExpect(jsonPath("$.code.css", containsString(":focus-visible")));

        // the whole path is on record, with the people who did it
        JsonNode detail = read(getAs(MODERATION + "/" + id, maxToken));
        assertEquals("user:ada", detail.path("history").get(0).path("changedBy").asText());
        getAs(MODERATION + "/" + id, maxToken).andExpect(jsonPath("$.history", hasSize(7)));
    }

    @Test
    void resubmittingIsOnlyPossibleAfterChangesWereRequested() throws Exception {
        String id = idOf(submitOk(adaToken, submission("too-early")));

        postAs(SUBMISSIONS + "/" + id + "/resubmit", adaToken, null).andExpect(status().isConflict())
                .andExpect(jsonPath("$.message", containsString("Only a submission with requested changes")));
        moderate(miaToken, id, "claim").andExpect(status().isOk());
        postAs(SUBMISSIONS + "/" + id + "/resubmit", adaToken, null).andExpect(status().isConflict());
    }

    @Test
    void resubmittingIsRefusedWhenTheCategoryWasDisabledMeanwhile() throws Exception {
        String id = idOf(submitOk(adaToken, submission("cat-disabled")));
        moderate(miaToken, id, "claim").andExpect(status().isOk());
        moderate(miaToken, id, "request-changes", reason("Please make the label text larger.")).andExpect(status().isOk());
        String adminToken = tokenFor(administrator("root-user"));
        JsonNode forms = null;
        for (JsonNode category : read(getAs(API + "/admin/categories", adminToken))) {
            if ("Forms".equals(category.path("name").asText())) {
                forms = category;
            }
        }
        putAs(API + "/admin/categories/" + forms.path("id").asLong(), adminToken,
                java.util.Map.of("name", "Forms", "description", forms.path("description").asText(""), "enabled", false))
                .andExpect(status().isOk());

        postAs(SUBMISSIONS + "/" + id + "/resubmit", adaToken, null).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem(containsString("category"))));
    }
}
