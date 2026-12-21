package com.componentlibrary;

import com.componentlibrary.entity.ComponentSubmission;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;

import java.time.Instant;

import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.startsWith;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Public submission: validation, duplicates, persistence, tracking token and privacy. */
class SubmissionApiTest extends SubmissionSupport {

    @Test
    void submissionIsStoredPendingAndReturnsATrackingTokenOnce() throws Exception {
        JsonNode created = submitOk(submission("mine-one"));
        assertEquals("PENDING", created.get("status").asText());
        String id = created.get("id").asText();
        String token = created.get("trackingToken").asText();
        assertTrue(token.startsWith("dlt_"));
        assertEquals(36, id.length());                 // random UUID, not a sequence number

        ComponentSubmission stored = submissionRepository.findByPublicId(id).orElseThrow();
        assertNotEquals(token, stored.getTrackingTokenHash());
        assertEquals(64, stored.getTrackingTokenHash().length()); // only a hash is stored
        assertFalse(stored.getTrackingTokenHash().contains(token));
        assertEquals("mine-one", stored.getActiveSlug());
    }

    @Test
    void pendingSubmissionsAreNeverPublic() throws Exception {
        submitOk(submission("hidden-one"));
        mvc.perform(get(API + "/components/hidden-one")).andExpect(status().isNotFound());
        mvc.perform(get(API + "/components").param("search", "hidden-one"))
                .andExpect(jsonPath("$.pagination.totalItems").value(0));
        mvc.perform(get(API + "/components/hidden-one/versions")).andExpect(status().isNotFound());
    }

    @Test
    void emptyAndMalformedBodiesAreRejected() throws Exception {
        mvc.perform(post(SUBMISSIONS).contentType("application/json").content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem("name is required")));
        mvc.perform(post(SUBMISSIONS).contentType("application/json").content("{not json"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Request body is missing or is not valid JSON"));
        mvc.perform(post(SUBMISSIONS).contentType("text/plain").content("hello"))
                .andExpect(status().isUnsupportedMediaType());
    }

    @Test
    void invalidFrameworkCategoryLicenseAndPreviewTypeAreRejected() throws Exception {
        ObjectNode body = submission("bad-values");
        body.putArray("frameworks").add("HTML").add("Cobol");
        body.put("category", "Nonexistent");
        body.put("license", "WTFPL");
        body.put("previewType", "huge");
        submit(body).andExpect(status().isBadRequest())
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
        submit(body).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem("React is listed but has no code")));

        ObjectNode other = submission("fw-mismatch-2");
        ((ObjectNode) other.get("code")).put("javascript", "console.log(1)"); // JS code, JavaScript not listed
        submit(other).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem("JavaScript code is present but JavaScript is not listed in frameworks")));
    }

    @Test
    void htmlIsRequired() throws Exception {
        ObjectNode body = submission("no-html");
        body.putArray("frameworks").add("CSS");
        ((ObjectNode) body.get("code")).put("html", "");
        submit(body).andExpect(status().isBadRequest());
    }

    @Test
    void metadataRulesAreEnforcedOnTheServer() throws Exception {
        ObjectNode body = submission("meta-rules");
        body.put("author", "DevLayers");
        body.putArray("tags").add("ok").add("Not Valid!");
        body.put("name", "Bad\u0007Name");
        submit(body).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem("author 'DevLayers' is reserved for official components")))
                .andExpect(jsonPath("$.details", hasItem("name contains control characters")))
                .andExpect(jsonPath("$.details", hasItem(startsWith("tag 'Not Valid!' is not valid"))));

        ObjectNode noTags = submission("no-tags");
        noTags.putArray("tags");
        submit(noTags).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem("at least one tag is required")));

        ObjectNode reserved = submission("featured");
        submit(reserved).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem("slug 'featured' is reserved")));
    }

    @Test
    void codeAndInputLengthsAreLimited() throws Exception {
        ObjectNode longCode = submission("long-code");
        ((ObjectNode) longCode.get("code")).put("html", "a".repeat(60001));
        submit(longCode).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem("code.html is longer than 60000 characters")));

        ObjectNode longName = submission("long-name");
        longName.put("name", "n".repeat(61));
        submit(longName).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.details", hasItem("name must be at most 60 characters")));
    }

    @Test
    void oversizedPayloadsAreRejectedBeforeTheyAreParsed() throws Exception {
        String huge = "{\"name\":\"" + "x".repeat(1_200_000) + "\"}";
        mvc.perform(post(SUBMISSIONS).contentType("application/json").content(huge))
                .andExpect(status().isPayloadTooLarge());
        assertEquals(0, submissionRepository.count());
    }

    @Test
    void unsafeCodeIsStoredAsInertText() throws Exception {
        ObjectNode body = submission("inert-code");
        ((ObjectNode) body.get("code")).put("html", "<script>alert(1)</script><p>x</p>");
        JsonNode created = submitOk(body);
        // Stored verbatim, never executed server-side, and only shown inside the sandboxed preview/code viewer.
        mvc.perform(moderatorGet(MODERATION + "/" + created.get("id").asText()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code.html").value("<script>alert(1)</script><p>x</p>"));
    }

    @Test
    void duplicateSlugsAreRejected() throws Exception {
        submit(submission("glass-card")).andExpect(status().isConflict())      // already public
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("already exists")));

        submitOk(submission("fresh-one"));
        ObjectNode again = submission("fresh-one");
        ((ObjectNode) again.get("code")).put("html", "<p>different</p>");
        submit(again).andExpect(status().isConflict())                          // already waiting for review
                .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("waiting for review")));
        assertEquals(1, submissionRepository.count());
    }

    @Test
    void identicalCodeIsRejected() throws Exception {
        submitOk(submission("same-code-a"));
        ObjectNode clone = submission("same-code-a");
        clone.put("slug", "same-code-b");
        // same code text as the first one (code references the slug, so copy it exactly)
        ((ObjectNode) clone.get("code")).put("html", "<p class=\"same-code-a\">hello</p>").put("css", ".same-code-a{color:red}");
        submit(clone).andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("Identical code has already been submitted."));
    }

    @Test
    void clientCannotChooseItsOwnStatusOrPopularity() throws Exception {
        ObjectNode body = submission("sneaky");
        body.put("status", "PUBLISHED");
        body.put("popularity", 999999);
        body.put("featured", true);
        JsonNode created = submitOk(body);
        assertEquals("PENDING", created.get("status").asText());
        mvc.perform(get(API + "/components/sneaky")).andExpect(status().isNotFound());
    }

    // ---------------------------------------------------------------- tracking

    @Test
    void statusLookupNeedsTheIdAndTheToken() throws Exception {
        JsonNode created = submitOk(submission("track-me"));
        String id = created.get("id").asText();
        String token = created.get("trackingToken").asText();

        mvc.perform(trackingGet(SUBMISSIONS + "/" + id + "/status", null)).andExpect(status().isUnauthorized());
        mvc.perform(trackingGet(SUBMISSIONS + "/" + id + "/status", "not-a-token")).andExpect(status().isUnauthorized());
        // a well-formed but wrong token looks exactly like an unknown id
        String wrong = "dlt_" + "A".repeat(43);
        mvc.perform(trackingGet(SUBMISSIONS + "/" + id + "/status", wrong)).andExpect(status().isNotFound());
        mvc.perform(trackingGet(SUBMISSIONS + "/00000000-0000-0000-0000-000000000000/status", token)).andExpect(status().isNotFound());
        mvc.perform(trackingGet(SUBMISSIONS + "/1/status", token)).andExpect(status().isNotFound()); // sequential ids do not work

        mvc.perform(trackingGet(SUBMISSIONS + "/" + id + "/status", token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.slug").value("track-me"))
                .andExpect(jsonPath("$.id").value(id));
        mvc.perform(trackingGet(SUBMISSIONS + "/" + id, token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.author").value("Ada Tester"))
                .andExpect(jsonPath("$.code").doesNotExist());
        mvc.perform(trackingGet(SUBMISSIONS + "/" + id + "/history", token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].previousStatus").value("DRAFT"))
                .andExpect(jsonPath("$[0].newStatus").value("PENDING"));
    }

    @Test
    void anotherSubmittersTokenDoesNotOpenMySubmission() throws Exception {
        JsonNode mine = submitOk(submission("mine-private"));
        JsonNode other = submitOk(submission("other-private"));
        mvc.perform(trackingGet(SUBMISSIONS + "/" + mine.get("id").asText() + "/status", other.get("trackingToken").asText()))
                .andExpect(status().isNotFound());
    }

    @Test
    void expiredTokensAreRefusedWithGone() throws Exception {
        JsonNode created = submitOk(submission("old-one"));
        String id = created.get("id").asText();
        var stored = submissionRepository.findByPublicId(id).orElseThrow();
        stored.setTrackingExpiresAt(Instant.now().minusSeconds(60));
        submissionRepository.save(stored);
        mvc.perform(trackingGet(SUBMISSIONS + "/" + id + "/status", created.get("trackingToken").asText()))
                .andExpect(status().isGone())
                .andExpect(jsonPath("$.message").value("This tracking token has expired."));
    }

    @Test
    void submissionResponsesAreNotCacheable() throws Exception {
        JsonNode created = submitOk(submission("no-cache"));
        mvc.perform(trackingGet(SUBMISSIONS + "/" + created.get("id").asText() + "/status", created.get("trackingToken").asText()))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.header()
                        .string("Cache-Control", org.hamcrest.Matchers.containsString("no-store")));
    }

    @Test
    void publicCatalogApiStillOffersNoWriteRoutes() throws Exception {
        mvc.perform(post(API + "/components").contentType("application/json").content("{}"))
                .andExpect(status().isMethodNotAllowed());
        mvc.perform(get(API + "/components").param("search", "Community"))
                .andExpect(jsonPath("$.data[*].slug", not(hasItem(startsWith("track")))));
    }
}
