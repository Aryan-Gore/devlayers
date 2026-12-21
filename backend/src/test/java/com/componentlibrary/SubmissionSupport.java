package com.componentlibrary;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.test.web.servlet.ResultActions;

import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

/** Helpers shared by the Phase 5 API tests. */
public abstract class SubmissionSupport extends ApiTestSupport {

    protected static final String SUBMISSIONS = API + "/submissions";
    protected static final String MODERATION = API + "/moderation/submissions";
    protected static final String MODERATOR_TOKEN = "test-moderator-token-0123456789-abcdefghij";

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

    protected ResultActions submit(ObjectNode body) throws Exception {
        return mvc.perform(post(SUBMISSIONS).contentType("application/json").content(json.writeValueAsString(body)));
    }

    /** Submits and returns { id, trackingToken, ... }. Fails the test if the submission is not accepted. */
    protected JsonNode submitOk(ObjectNode body) throws Exception {
        String response = submit(body).andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return json.readTree(response);
    }

    protected MockHttpServletRequestBuilder trackingGet(String path, String token) {
        MockHttpServletRequestBuilder request = get(path);
        if (token != null) {
            request = request.header("X-Tracking-Token", token);
        }
        return request;
    }

    protected MockHttpServletRequestBuilder moderatorGet(String path) {
        return get(path).header("X-Moderator-Token", MODERATOR_TOKEN);
    }

    protected ResultActions moderate(String id, String action, String body) throws Exception {
        return mvc.perform(post(MODERATION + "/" + id + "/" + action)
                .header("X-Moderator-Token", MODERATOR_TOKEN)
                .header("X-Moderator-Name", "Reviewer One")
                .contentType("application/json").content(body == null ? "{}" : body));
    }
}
