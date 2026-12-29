package com.componentlibrary;

import com.componentlibrary.entity.AccountStatus;
import com.componentlibrary.entity.ComponentSubmission;
import com.componentlibrary.entity.Role;
import com.componentlibrary.entity.User;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Instant;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.startsWith;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Submitting a component with an account: who may, what is validated and stored, and who may read it afterwards. */
class SubmissionApiTest extends SubmissionSupport {

    private User ada;
    private String adaToken;
    private String bobToken;
    private String modToken;

    @BeforeEach
    void people() {
        ada = member("ada");
        adaToken = tokenFor(ada);
        bobToken = tokenFor(member("bob"));
        modToken = tokenFor(moderator("mia"));
    }

    // ---------------------------------------------------------------- who may submit

    @Test
    void submissionIsStoredPendingAndOwnedByTheSubmitterWithoutATrackingToken() throws Exception {
        JsonNode created = submitOk(adaToken, submission("mine-one"));
        assertEquals("PENDING", created.get("status").asText());
        String id = idOf(created);
        assertEquals(36, id.length());                 // random UUID, not a sequence number
        assertFalse(created.has("trackingToken"));
        assertFalse(created.has("code"));              // the creation response never echoes code

        ComponentSubmission stored = submissionRepository.findByPublicId(id).orElseThrow();
        assertEquals(1, submissionRepository.countByOwner_Id(ada.getId()));
        assertFalse(stored.isLegacyUnclaimed());
        assertEquals(64, stored.getTrackingTokenHash().length());
        // the mandatory token column holds a random hash that expired at creation: it can never open anything
        assertTrue(stored.getTrackingExpiresAt().isBefore(Instant.now()));
        assertEquals("mine-one", stored.getActiveSlug());
    }

    @Test
    void anonymousVisitorsCannotSubmit() throws Exception {
        submit(null, submission("anon-one")).andExpect(status().isUnauthorized());
        submit("not-a-token", submission("anon-two")).andExpect(status().isUnauthorized());
        assertEquals(0, submissionRepository.count());
    }

    @Test
    void anAccountWithAnUnverifiedEmailCannotSubmit() throws Exception {
        String token = tokenFor(createUser("una", Role.USER, false));

        submit(token, submission("unverified-one")).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message", containsString("Verify your email")));
        assertEquals(0, submissionRepository.count());
    }

    @Test
    void aSuspendedAccountCannotSubmitEvenWithAnAccessTokenIssuedBeforeTheSuspension() throws Exception {
        User sam = member("sam");
        String token = tokenFor(sam);
        User suspended = reload(sam);
        suspended.setAccountStatus(AccountStatus.SUSPENDED);
        users.saveAndFlush(suspended);

        submit(token, submission("suspended-one")).andExpect(status().isUnauthorized());
        assertEquals(0, submissionRepository.count());
    }

    @Test
    void aBlankAuthorDefaultsToTheAccountsFullNameButTheOwnerIsTheAccount() throws Exception {
        ObjectNode body = submission("no-author");
        body.put("author", "");
        String id = idOf(submitOk(adaToken, body));

        getAs(SUBMISSIONS + "/" + id, adaToken).andExpect(status().isOk())
                .andExpect(jsonPath("$.author").value("Ada Tester"));

        // an author name is only a display name: claiming someone else's name does not change who owns it
        ObjectNode pretend = submission("pretend-author");
        pretend.put("author", "Bob Tester");
        String pretendId = idOf(submitOk(adaToken, pretend));
        getAs(SUBMISSIONS + "/" + pretendId + "/status", bobToken).andExpect(status().isNotFound());
        getAs(SUBMISSIONS + "/" + pretendId + "/status", adaToken).andExpect(status().isOk());
    }

    // ---------------------------------------------------------------- what is validated

    @Test
    void pendingSubmissionsAreNeverPublic() throws Exception {
        submitOk(adaToken, submission("hidden-one"));
        mvc.perform(get(API + "/components/hidden-one")).andExpect(status().isNotFound());
        mvc.perform(get(API + "/components").param("search", "hidden-one"))
                .andExpect(jsonPath("$.pagination.totalItems").value(0));
        mvc.perform(get(API + "/components/hidden-one/versions")).andExpect(status().isNotFound());
    }

    @Test
    void emptyAndMalformedBodiesAreRejected() throws Exception {
        String bearer = "Bearer " + adaToken;
        mvc.perform(post(SUBMISSIONS).header("Authorization", bearer).contentType("application/json").content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem("name is required")));
        mvc.perform(post(SUBMISSIONS).header("Authorization", bearer).contentType("application/json").content("{not json"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Request body is missing or is not valid JSON"));
        mvc.perform(post(SUBMISSIONS).header("Authorization", bearer).contentType("text/plain").content("hello"))
                .andExpect(status().isUnsupportedMediaType());
    }

    @Test
    void invalidFrameworkCategoryLicenseAndPreviewTypeAreRejected() throws Exception {
        ObjectNode body = submission("bad-values");
        body.putArray("frameworks").add("HTML").add("Cobol");
        body.put("category", "Nonexistent");
        body.put("license", "WTFPL");
        body.put("previewType", "huge");
        submit(adaToken, body).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem("framework 'Cobol' is not supported")))
                .andExpect(jsonPath("$.details", hasItem("category 'Nonexistent' does not exist")))
                .andExpect(jsonPath("$.details", hasItem(startsWith("license must be one of"))))
                .andExpect(jsonPath("$.details", hasItem(startsWith("previewType must be one of"))));
        assertEquals(0, submissionRepository.count());
    }

    @Test
    void advertisedFrameworksMustHaveCodeAndViceVersa() throws Exception {
        ObjectNode body = submission("fw-mismatch");
        body.putArray("frameworks").add("HTML").add("CSS").add("React");   // no React code
        submit(adaToken, body).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem("React is listed but has no code")));

        ObjectNode other = submission("fw-mismatch-2");
        ((ObjectNode) other.get("code")).put("javascript", "console.log(1)"); // JS code, JavaScript not listed
        submit(adaToken, other).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem("JavaScript code is present but JavaScript is not listed in frameworks")));
    }

    @Test
    void htmlIsRequired() throws Exception {
        ObjectNode body = submission("no-html");
        body.putArray("frameworks").add("CSS");
        ((ObjectNode) body.get("code")).put("html", "");
        submit(adaToken, body).andExpect(status().isBadRequest());
    }

    @Test
    void metadataRulesAreEnforcedOnTheServer() throws Exception {
        ObjectNode body = submission("meta-rules");
        body.put("author", "DevLayers");
        body.putArray("tags").add("ok").add("Not Valid!");
        body.put("name", "Bad\u0007Name");
        submit(adaToken, body).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem("author 'DevLayers' is reserved for official components")))
                .andExpect(jsonPath("$.details", hasItem("name contains control characters")))
                .andExpect(jsonPath("$.details", hasItem(startsWith("tag 'Not Valid!' is not valid"))));

        ObjectNode noTags = submission("no-tags");
        noTags.putArray("tags");
        submit(adaToken, noTags).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem("at least one tag is required")));

        ObjectNode reserved = submission("featured");
        submit(adaToken, reserved).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem("slug 'featured' is reserved")));
    }

    @Test
    void codeAndInputLengthsAreLimited() throws Exception {
        ObjectNode longCode = submission("long-code");
        ((ObjectNode) longCode.get("code")).put("html", "a".repeat(60001));
        submit(adaToken, longCode).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem("code.html is longer than 60000 characters")));

        ObjectNode longName = submission("long-name");
        longName.put("name", "n".repeat(61));
        submit(adaToken, longName).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem("name must be at most 60 characters")));
    }

    @Test
    void oversizedPayloadsAreRejectedBeforeTheyAreParsed() throws Exception {
        String huge = "{\"name\":\"" + "x".repeat(1_200_000) + "\"}";
        postAs(SUBMISSIONS, adaToken, huge).andExpect(status().isPayloadTooLarge());
        assertEquals(0, submissionRepository.count());
    }

    @Test
    void unsafeCodeIsStoredAsInertText() throws Exception {
        ObjectNode body = submission("inert-code");
        ((ObjectNode) body.get("code")).put("html", "<script>alert(1)</script><p>x</p>");
        JsonNode created = submitOk(adaToken, body);
        // Stored verbatim, never executed server-side, and only shown inside the sandboxed preview/code viewer.
        getAs(MODERATION + "/" + idOf(created), modToken)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code.html").value("<script>alert(1)</script><p>x</p>"));
    }

    @Test
    void duplicateSlugsAreRejected() throws Exception {
        submit(adaToken, submission("glass-card")).andExpect(status().isConflict())      // already public
                .andExpect(jsonPath("$.message").value(containsString("already exists")));

        submitOk(adaToken, submission("fresh-one"));
        ObjectNode again = submission("fresh-one");
        ((ObjectNode) again.get("code")).put("html", "<p>different</p>");
        submit(bobToken, again).andExpect(status().isConflict())                          // already waiting for review
                .andExpect(jsonPath("$.message").value(containsString("waiting for review")));
        assertEquals(1, submissionRepository.count());
    }

    @Test
    void identicalCodeIsRejected() throws Exception {
        submitOk(adaToken, submission("same-code-a"));
        ObjectNode clone = submission("same-code-a");
        clone.put("slug", "same-code-b");
        // same code text as the first one (code references the slug, so copy it exactly)
        ((ObjectNode) clone.get("code")).put("html", "<p class=\"same-code-a\">hello</p>").put("css", ".same-code-a{color:red}");
        submit(bobToken, clone).andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("Identical code has already been submitted."));
    }

    @Test
    void clientCannotChooseItsOwnStatusOwnerOrPopularity() throws Exception {
        ObjectNode body = submission("sneaky");
        body.put("status", "PUBLISHED");
        body.put("popularity", 999999);
        body.put("featured", true);
        body.put("ownerId", 1);
        body.put("owner", "bob");
        JsonNode created = submitOk(adaToken, body);
        assertEquals("PENDING", created.get("status").asText());
        mvc.perform(get(API + "/components/sneaky")).andExpect(status().isNotFound());
        assertEquals(1, submissionRepository.countByOwner_Id(ada.getId()));
    }

    // ---------------------------------------------------------------- who may read it

    @Test
    void theOwnerReadsStatusDetailAndHistoryWithoutAnyToken() throws Exception {
        String id = idOf(submitOk(adaToken, submission("track-me")));

        getAs(SUBMISSIONS + "/" + id + "/status", adaToken).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.slug").value("track-me"))
                .andExpect(jsonPath("$.id").value(id))
                .andExpect(jsonPath("$.canEdit").value(true))
                .andExpect(jsonPath("$.legacy").value(false));
        getAs(SUBMISSIONS + "/" + id, adaToken).andExpect(status().isOk())
                .andExpect(jsonPath("$.author").value("Ada Tester"))
                .andExpect(jsonPath("$.code.html").value("<p class=\"track-me\">hello</p>"));
        getAs(SUBMISSIONS + "/" + id + "/history", adaToken).andExpect(status().isOk())
                .andExpect(jsonPath("$[0].previousStatus").value("DRAFT"))
                .andExpect(jsonPath("$[0].newStatus").value("PENDING"));
    }

    @Test
    void everyoneElseGetsTheSameNotFoundAsForAnIdThatDoesNotExist() throws Exception {
        String id = idOf(submitOk(adaToken, submission("private-one")));
        String adminToken = tokenFor(administrator("root-user"));

        for (String path : new String[]{"", "/status", "/history"}) {
            getAs(SUBMISSIONS + "/" + id + path, bobToken).andExpect(status().isNotFound());
            getAs(SUBMISSIONS + "/" + id + path, modToken).andExpect(status().isNotFound());   // moderators use /moderation
            getAs(SUBMISSIONS + "/" + id + path, adminToken).andExpect(status().isNotFound());
        }
        String unknown = "00000000-0000-0000-0000-000000000000";
        String reference = getAs(SUBMISSIONS + "/" + id + "/status", bobToken).andReturn().getResponse().getContentAsString();
        String missing = getAs(SUBMISSIONS + "/" + unknown + "/status", bobToken).andExpect(status().isNotFound())
                .andReturn().getResponse().getContentAsString();
        assertEquals(json.readTree(reference).path("message"), json.readTree(missing).path("message"));
        getAs(SUBMISSIONS + "/1/status", adaToken).andExpect(status().isNotFound());              // sequential ids do not exist
        getAs(SUBMISSIONS + "/not-a-uuid/status", adaToken).andExpect(status().isNotFound());
    }

    @Test
    void anonymousCallersAreAskedToSignInAndATrackingTokenOpensNothingOwned() throws Exception {
        String id = idOf(submitOk(adaToken, submission("owned-one")));

        getAs(SUBMISSIONS + "/" + id + "/status", null).andExpect(status().isUnauthorized());
        getAs(SUBMISSIONS + "/" + id, null).andExpect(status().isUnauthorized());
        // a well formed tracking token (any) cannot read an account-owned submission: same answer as an unknown id
        String wellFormed = "dlt_" + "A".repeat(43);
        mvc.perform(get(SUBMISSIONS + "/" + id + "/status").header("X-Tracking-Token", wellFormed))
                .andExpect(status().isNotFound());
        mvc.perform(get(SUBMISSIONS + "/" + id + "/status").header("X-Tracking-Token", wellFormed)
                        .header("Authorization", "Bearer " + bobToken))
                .andExpect(status().isNotFound());
    }

    @Test
    void submissionResponsesAreNotCacheable() throws Exception {
        String id = idOf(submitOk(adaToken, submission("no-cache")));

        getAs(SUBMISSIONS + "/" + id + "/status", adaToken)
                .andExpect(header().string("Cache-Control", containsString("no-store")));
    }

    @Test
    void theCatalogOffersNoWriteRoutesAndNoPublicListOfSubmissions() throws Exception {
        String adminToken = tokenFor(administrator("root-user"));

        postAs(API + "/components", null, "{}").andExpect(status().isUnauthorized());
        postAs(API + "/components", adminToken, "{}").andExpect(status().isForbidden());    // even an administrator
        putAs(API + "/components/glass-card", adminToken, "{}").andExpect(status().isForbidden());
        deleteAs(API + "/components/glass-card", adminToken).andExpect(status().isForbidden());
        getAs(SUBMISSIONS, adaToken).andExpect(status().isMethodNotAllowed());
        getAs(SUBMISSIONS, null).andExpect(status().isUnauthorized());
    }
}
