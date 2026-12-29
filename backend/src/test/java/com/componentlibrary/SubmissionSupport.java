package com.componentlibrary;

import com.componentlibrary.entity.ComponentSubmission;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.test.web.servlet.ResultActions;

import java.time.Instant;
import java.util.Map;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Helpers shared by the submission and moderation tests. Everything is done as a signed-in account. */
public abstract class SubmissionSupport extends AccountTestSupport {

    protected static final String SUBMISSIONS = API + "/submissions";
    protected static final String MODERATION = API + "/moderation/submissions";

    protected ObjectNode submission(String slug) {
        ObjectNode node = json.createObjectNode();
        node.put("name", "Community " + slug);
        node.put("slug", slug);
        node.put("description", "A community contributed component used by the automated tests.");
        node.put("category", "Forms");
        node.putArray("frameworks").add("HTML").add("CSS");
        node.putArray("tags").add("Community").add("test thing");
        node.put("author", "Ada Tester");
        node.put("license", "MIT");
        node.put("previewType", "card");
        node.putObject("code").put("html", "<p class=\"" + slug + "\">hello</p>").put("css", "." + slug + "{color:red}");
        return node;
    }

    protected ResultActions submit(String accessToken, ObjectNode body) throws Exception {
        return postAs(SUBMISSIONS, accessToken, body);
    }

    /** Submits as the token's owner and returns { id, status, slug, submittedAt }. Fails if it is not accepted. */
    protected JsonNode submitOk(String accessToken, ObjectNode body) throws Exception {
        return read(submit(accessToken, body).andExpect(status().isCreated()));
    }

    protected String idOf(JsonNode created) {
        return created.path("id").asText();
    }

    /** POST /moderation/submissions/{id}/{action} with the given JSON body (an empty object by default). */
    protected ResultActions moderate(String accessToken, String id, String action, Object body) throws Exception {
        return postAs(MODERATION + "/" + id + "/" + action, accessToken, body == null ? "{}" : body);
    }

    protected ResultActions moderate(String accessToken, String id, String action) throws Exception {
        return moderate(accessToken, id, action, null);
    }

    protected Map<String, String> reason(String text) {
        return Map.of("reason", text);
    }

    /** Moves a stored submission's tracking token expiry (legacy flows only). */
    protected void expireTracking(String id) {
        ComponentSubmission stored = submissionRepository.findByPublicId(id).orElseThrow();
        stored.setTrackingExpiresAt(Instant.now().minusSeconds(60));
        submissionRepository.save(stored);
    }
}
