package com.componentlibrary;

import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;

import static org.hamcrest.Matchers.hasItem;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class AdminImportTest extends ApiTestSupport {

    private static final String IMPORT = API + "/admin/components/import";

    private ObjectNode component(String slug, String id) {
        ObjectNode node = json.createObjectNode();
        if (id != null) {
            node.put("id", id);
        }
        node.put("slug", slug);
        node.put("name", "Imported " + slug);
        node.put("description", "A component created through the admin import in a test.");
        node.put("category", "Forms");
        node.putArray("frameworks").add("HTML").add("CSS");
        node.putArray("tags").add("Imported Thing").add("form");
        node.put("license", "MIT");
        node.put("previewType", "card");
        node.putObject("code").put("html", "<p>hello</p>").put("css", "p{color:red}");
        return node;
    }

    private String envelope(ObjectNode... components) throws Exception {
        ObjectNode root = json.createObjectNode();
        root.put("format", "devlayers-components");
        root.put("version", 1);
        ArrayNode array = root.putArray("components");
        for (ObjectNode node : components) {
            array.add(node);
        }
        return json.writeValueAsString(root);
    }

    private org.springframework.test.web.servlet.ResultActions importWith(String token, String query, String body) throws Exception {
        var request = post(IMPORT + query).contentType("application/json").content(body);
        if (token != null) {
            request = request.header("X-Admin-Token", token);
        }
        return mvc.perform(request);
    }

    @Test
    void importNeedsTheAdminToken() throws Exception {
        String body = envelope(component("form-one", null));
        importWith(null, "", body).andExpect(status().isUnauthorized());
        importWith("wrong", "", body).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.message").value("Invalid or missing admin token"));
        assertEquals(6, components.count());
    }

    @Test
    void importedComponentsPersistAndAppearInTheCatalog() throws Exception {
        importWith("test-token", "", envelope(component("form-one", "local-abc123")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.imported").value(1))
                .andExpect(jsonPath("$.items[0].status").value("IMPORTED"));

        assertEquals(7, components.count());
        mvc.perform(get(API + "/components/form-one"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value("local-abc123"))
                .andExpect(jsonPath("$.author").value("DevLayers"))
                .andExpect(jsonPath("$.tags[0]").value("imported-thing"))
                .andExpect(jsonPath("$.code.css").value("p{color:red}"));
        mvc.perform(get(API + "/components").param("search", "form-one"))
                .andExpect(jsonPath("$.pagination.totalItems").value(1));
        mvc.perform(get(API + "/categories/forms")).andExpect(jsonPath("$.count").value(1));
    }

    @Test
    void duplicateSlugsAndIdsAreSkippedNotOverwritten() throws Exception {
        ObjectNode duplicateSlug = component("glass-card", null).put("name", "Hijacked");
        ObjectNode duplicateId = component("another-one", "cmp-001");
        importWith("test-token", "", envelope(duplicateSlug, duplicateId, component("fresh-one", null)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.imported").value(1))
                .andExpect(jsonPath("$.skipped").value(2))
                .andExpect(jsonPath("$.items[0].status").value("SKIPPED_DUPLICATE"))
                .andExpect(jsonPath("$.items[1].status").value("SKIPPED_DUPLICATE"))
                .andExpect(jsonPath("$.items[2].status").value("IMPORTED"));

        mvc.perform(get(API + "/components/glass-card")).andExpect(jsonPath("$.name").value("Glass Card"));
        assertEquals(7, components.count());
    }

    @Test
    void duplicatesInsideOneFileAreDetected() throws Exception {
        importWith("test-token", "", envelope(component("same-slug", null), component("same-slug", null)))
                .andExpect(jsonPath("$.imported").value(1))
                .andExpect(jsonPath("$.skipped").value(1));
    }

    @Test
    void strictModeRejectsTheWholeFileAndWritesNothing() throws Exception {
        importWith("test-token", "?mode=strict", envelope(component("glass-card", null), component("fresh-one", null)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.imported").value(0))
                .andExpect(jsonPath("$.items[1].status").value("NOT_IMPORTED"));
        assertEquals(6, components.count());
    }

    @Test
    void invalidEntriesAreReportedWithUsefulMessages() throws Exception {
        ObjectNode bad = component("bad-one", null);
        bad.put("category", "Unknown Things");
        bad.putObject("code").put("html", "").put("css", "p{}");
        bad.put("license", "Proprietary");
        importWith("test-token", "", envelope(bad, component("good-one", null)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.invalid").value(1))
                .andExpect(jsonPath("$.imported").value(1))
                .andExpect(jsonPath("$.items[0].status").value("INVALID"))
                .andExpect(jsonPath("$.items[0].messages", hasItem("category 'Unknown Things' does not exist")))
                .andExpect(jsonPath("$.items[0].messages", hasItem("code.html is required")))
                .andExpect(jsonPath("$.items[0].messages", hasItem("HTML is listed but has no code")));
        assertEquals(7, components.count());
    }

    @Test
    void frameworkAndCodeMustAgree() throws Exception {
        ObjectNode mismatch = component("mismatch", null);
        ((ObjectNode) mismatch.get("code")).put("javascript", "alert(1)");
        importWith("test-token", "", envelope(mismatch))
                .andExpect(jsonPath("$.invalid").value(1))
                .andExpect(jsonPath("$.items[0].messages", hasItem("JavaScript code is present but JavaScript is not listed in frameworks")));
    }

    @Test
    void dryRunReportsWithoutWriting() throws Exception {
        importWith("test-token", "?dryRun=true", envelope(component("form-one", null)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.dryRun").value(true))
                .andExpect(jsonPath("$.items[0].status").value("WOULD_IMPORT"));
        assertEquals(6, components.count());
    }

    @Test
    void scriptsInImportedCodeAreStoredAsPlainTextAndNeverRun() throws Exception {
        ObjectNode withScript = component("script-test", null);
        withScript.putObject("code").put("html", "<script>alert(1)</script>").put("css", "p{}");
        importWith("test-token", "", envelope(withScript)).andExpect(jsonPath("$.imported").value(1));
        mvc.perform(get(API + "/components/script-test"))
                .andExpect(jsonPath("$.code.html").value("<script>alert(1)</script>"));
    }

    @Test
    void malformedAndEmptyBodiesAreRejected() throws Exception {
        importWith("test-token", "", "{not json").andExpect(status().isBadRequest());
        importWith("test-token", "", "{\"components\": []}").andExpect(status().isBadRequest());
        importWith("test-token", "?mode=nonsense", envelope(component("x-one", null))).andExpect(status().isBadRequest());
        importWith("test-token", "", "{\"format\":\"other\",\"components\":[{}]}").andExpect(status().isBadRequest());
    }

    @Test
    void oversizedImportIsRejectedBeforeItIsProcessed() throws Exception {
        ObjectNode big = component("big-one", null);
        big.putObject("code").put("html", "x".repeat(120_000));
        importWith("test-token", "", envelope(big)).andExpect(status().isPayloadTooLarge());
        assertEquals(6, components.count());
    }

    @Test
    void theAdminAreaCannotBeReadWithGet() throws Exception {
        mvc.perform(get(IMPORT).header("X-Admin-Token", "test-token")).andExpect(status().isUnauthorized()); // only POST is open; other methods fall under the ADMIN-role rule
    }
}
