package com.componentlibrary;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.nullValue;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Moderator access, the status machine, rejection, publishing, public visibility and versioning. */
class ModerationWorkflowTest extends SubmissionSupport {

    private static final String INTERNAL_NOTE = "Looks fine, internal only: checked contrast";

    // ---------------------------------------------------------------- access

    @Test
    void moderationNeedsTheModeratorToken() throws Exception {
        mvc.perform(get(MODERATION)).andExpect(status().isUnauthorized());
        mvc.perform(get(MODERATION).header("X-Moderator-Token", "wrong")).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value("Invalid or missing moderator token"));
        mvc.perform(post(MODERATION + "/00000000-0000-0000-0000-000000000000/approve")
                .contentType("application/json").content("{}")).andExpect(status().isUnauthorized());
        mvc.perform(moderatorGet(MODERATION)).andExpect(status().isOk());
    }

    @Test
    void theAdminImportTokenDoesNotOpenModeration() throws Exception {
        mvc.perform(get(MODERATION).header("X-Moderator-Token", "test-token")).andExpect(status().isUnauthorized());
        mvc.perform(get(MODERATION).header("X-Admin-Token", "test-token")).andExpect(status().isUnauthorized());
    }

    @Test
    void moderationActionsRejectOversizedBodies() throws Exception {
        JsonNode created = submitOk(submission("big-body"));
        mvc.perform(post(MODERATION + "/" + created.get("id").asText() + "/claim")
                        .header("X-Moderator-Token", MODERATOR_TOKEN)
                        .contentType("application/json").content("{\"note\":\"" + "x".repeat(20000) + "\"}"))
                .andExpect(status().isPayloadTooLarge());
    }

    // ---------------------------------------------------------------- queue

    @Test
    void queueIsPaginatedFilteredAndSearchedInTheDatabase() throws Exception {
        submitOk(submission("queue-alpha"));
        submitOk(submission("queue-beta"));
        ObjectNode other = submission("queue-gamma");
        other.put("category", "Cards");
        submitOk(other);

        mvc.perform(moderatorGet(MODERATION).param("size", "2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data", hasSize(2)))
                .andExpect(jsonPath("$.pagination.totalItems").value(3))
                .andExpect(jsonPath("$.pagination.totalPages").value(2))
                .andExpect(jsonPath("$.pagination.hasNextPage").value(true))
                .andExpect(jsonPath("$.data[0].code").doesNotExist());      // lightweight rows: no code
        mvc.perform(moderatorGet(MODERATION).param("category", "Cards"))
                .andExpect(jsonPath("$.pagination.totalItems").value(1))
                .andExpect(jsonPath("$.data[0].slug").value("queue-gamma"));
        mvc.perform(moderatorGet(MODERATION).param("search", "beta"))
                .andExpect(jsonPath("$.pagination.totalItems").value(1));
        mvc.perform(moderatorGet(MODERATION).param("status", "APPROVED"))
                .andExpect(jsonPath("$.pagination.totalItems").value(0));
        mvc.perform(moderatorGet(MODERATION).param("sort", "name").param("direction", "asc"))
                .andExpect(jsonPath("$.data[0].slug").value("queue-alpha"));
        mvc.perform(moderatorGet(MODERATION).param("status", "NOPE")).andExpect(status().isBadRequest());
        mvc.perform(moderatorGet(MODERATION).param("sort", "password")).andExpect(status().isBadRequest());
        mvc.perform(moderatorGet(MODERATION + "/counts"))
                .andExpect(jsonPath("$.byStatus.PENDING").value(3))
                .andExpect(jsonPath("$.total").value(3));
    }

    // ---------------------------------------------------------------- the full journey

    @Test
    void submitReviewApprovePublishAndItAppearsPublicly() throws Exception {
        // 1. submit, 2. not public
        JsonNode created = submitOk(submission("journey-one"));
        String id = created.get("id").asText();
        String token = created.get("trackingToken").asText();
        mvc.perform(get(API + "/components/journey-one")).andExpect(status().isNotFound());

        // 3. tracking
        mvc.perform(trackingGet(SUBMISSIONS + "/" + id + "/status", token)).andExpect(jsonPath("$.status").value("PENDING"));

        // 4-5. moderator sees it, with code and no validation problems
        mvc.perform(moderatorGet(MODERATION + "/" + id))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.publiclyVisible").value(false))
                .andExpect(jsonPath("$.validationProblems", hasSize(0)))
                .andExpect(jsonPath("$.code.css").value(".journey-one{color:red}"))
                .andExpect(jsonPath("$.history", hasSize(1)));

        // 6. claim, approve; still not public
        moderate(id, "claim", null).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("UNDER_REVIEW"))
                .andExpect(jsonPath("$.claimedBy").value("moderator:Reviewer One"));
        moderate(id, "approve", "{\"note\":\"" + INTERNAL_NOTE + "\"}").andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("APPROVED"));
        mvc.perform(get(API + "/components/journey-one")).andExpect(status().isNotFound());
        mvc.perform(get(API + "/components").param("search", "journey-one"))
                .andExpect(jsonPath("$.pagination.totalItems").value(0));

        // 7. publish
        moderate(id, "publish", null).andExpect(status().isOk())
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

        // the contributor sees PUBLISHED but never the internal note
        mvc.perform(trackingGet(SUBMISSIONS + "/" + id + "/status", token))
                .andExpect(jsonPath("$.status").value("PUBLISHED"))
                .andExpect(jsonPath("$.publishedSlug").value("journey-one"));
        String publicHistory = mvc.perform(trackingGet(SUBMISSIONS + "/" + id + "/history", token))
                .andExpect(jsonPath("$", hasSize(4))).andReturn().getResponse().getContentAsString();
        assertEquals(false, publicHistory.contains("internal only"));
        // the moderator sees the note and who acted
        mvc.perform(moderatorGet(MODERATION + "/" + id))
                .andExpect(jsonPath("$.publiclyVisible").value(true))
                .andExpect(jsonPath("$.history[*].feedback", hasItem(INTERNAL_NOTE)))
                .andExpect(jsonPath("$.history[2].changedBy").value("moderator:Reviewer One"));
    }

    @Test
    void rejectionNeedsAReasonAndTheContributorSeesIt() throws Exception {
        JsonNode created = submitOk(submission("to-reject"));
        String id = created.get("id").asText();
        String token = created.get("trackingToken").asText();

        moderate(id, "reject", "{\"reason\":\"not under review yet\"}").andExpect(status().isConflict());
        moderate(id, "claim", null).andExpect(status().isOk());
        moderate(id, "reject", "{}").andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details[0]", containsString("reason")));
        moderate(id, "reject", "{\"reason\":\"no\"}").andExpect(status().isBadRequest());
        moderate(id, "reject", "{\"reason\":\"The preview does not render on mobile widths.\"}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("REJECTED"))
                .andExpect(jsonPath("$.rejectionReason").value("The preview does not render on mobile widths."));

        mvc.perform(trackingGet(SUBMISSIONS + "/" + id + "/status", token))
                .andExpect(jsonPath("$.status").value("REJECTED"))
                .andExpect(jsonPath("$.rejectionReason").value("The preview does not render on mobile widths."));
        mvc.perform(trackingGet(SUBMISSIONS + "/" + id + "/history", token))
                .andExpect(jsonPath("$[2].feedback").value("The preview does not render on mobile widths."));

        // a rejected submission can never be published, and its slug is free again
        moderate(id, "publish", null).andExpect(status().isConflict());
        moderate(id, "approve", null).andExpect(status().isConflict());
        mvc.perform(get(API + "/components/to-reject")).andExpect(status().isNotFound());
        ObjectNode retry = submission("to-reject");
        ((ObjectNode) retry.get("code")).put("css", ".to-reject{color:blue}");
        submitOk(retry);
    }

    @Test
    void illegalTransitionsAreRefused() throws Exception {
        JsonNode created = submitOk(submission("order-matters"));
        String id = created.get("id").asText();
        moderate(id, "approve", null).andExpect(status().isConflict())          // PENDING cannot be approved
                .andExpect(jsonPath("$.message").value("A submission that is PENDING cannot become APPROVED"));
        moderate(id, "publish", null).andExpect(status().isConflict());          // nor published
        moderate(id, "claim", null).andExpect(status().isOk());
        moderate(id, "claim", null).andExpect(status().isConflict());            // not twice
        moderate(id, "publish", null).andExpect(status().isConflict());          // UNDER_REVIEW cannot be published
        moderate(id, "approve", null).andExpect(status().isOk());
        moderate(id, "reject", "{\"reason\":\"too late now\"}").andExpect(status().isConflict()); // APPROVED cannot be rejected
        mvc.perform(get(API + "/components/order-matters")).andExpect(status().isNotFound());
        moderate(id, "publish", null).andExpect(status().isOk());
        moderate(id, "publish", null).andExpect(status().isConflict());          // no double publishing
        moderate("not-a-uuid", "claim", null).andExpect(status().isNotFound());
    }

    // ---------------------------------------------------------------- publishing failures

    @Test
    void publishFailsCleanlyWhenTheSlugWasTakenAfterApproval() throws Exception {
        JsonNode created = submitOk(submission("race-slug"));
        String id = created.get("id").asText();
        moderate(id, "claim", null).andExpect(status().isOk());
        moderate(id, "approve", null).andExpect(status().isOk());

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

        moderate(id, "publish", null).andExpect(status().isConflict())
                .andExpect(jsonPath("$.message", containsString("already exists")));

        // the submission is still APPROVED (retryable), the public component is untouched, the failure is on record
        mvc.perform(moderatorGet(MODERATION + "/" + id))
                .andExpect(jsonPath("$.status").value("APPROVED"))
                .andExpect(jsonPath("$.publiclyVisible").value(false))
                .andExpect(jsonPath("$.history[*].feedback", hasItem(org.hamcrest.Matchers.startsWith("Publish failed and was rolled back"))));
        mvc.perform(get(API + "/components/race-slug")).andExpect(jsonPath("$.name").value("Admin version"));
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
        JsonNode created = submitOk(update);
        String id = created.get("id").asText();

        // an update does not touch the public component until it is published
        mvc.perform(get(API + "/components/glass-card")).andExpect(jsonPath("$.version").value("1.0.0"));

        moderate(id, "claim", null).andExpect(status().isOk());
        moderate(id, "approve", null).andExpect(status().isOk());
        moderate(id, "publish", null).andExpect(status().isOk()).andExpect(jsonPath("$.version").value("1.1.0"));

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
        submit(missing).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details[0]", containsString("no published component")));

        ObjectNode noDescription = submission("glass-card");
        noDescription.put("updatesSlug", "glass-card");
        submit(noDescription).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem("versionDescription is required when proposing an update")));

        ObjectNode stray = submission("stray-bump");
        stray.put("versionBump", "major");
        submit(stray).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem("versionBump can only be used together with updatesSlug")));
    }

    @Test
    void thereIsNoPublicListOfSubmissions() throws Exception {
        JsonNode created = submitOk(submission("only-via-token"));
        mvc.perform(get(SUBMISSIONS)).andExpect(status().isMethodNotAllowed());
        assertEquals(null, created.get("code"));          // the creation response never echoes code
    }
}
