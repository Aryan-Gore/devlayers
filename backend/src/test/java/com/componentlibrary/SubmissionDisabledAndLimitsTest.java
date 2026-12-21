package com.componentlibrary;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Submission and moderation routes are hidden unless their secrets are configured. */
@SpringBootTest(properties = {"app.submissions.token-secret=", "app.moderation.token="})
@AutoConfigureMockMvc
@ActiveProfiles("test")
class SubmissionDisabledAndLimitsTest {

    @Autowired
    MockMvc mvc;

    @Test
    void submissionsAreHiddenWithoutATrackingSecret() throws Exception {
        mvc.perform(post("/api/v1/submissions").contentType("application/json").content("{}")).andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/submissions/x/status")).andExpect(status().isNotFound());
    }

    @Test
    void moderationIsHiddenWithoutAModeratorToken() throws Exception {
        mvc.perform(get("/api/v1/moderation/submissions").header("X-Moderator-Token", "anything"))
                .andExpect(status().isNotFound());
    }

    @Test
    void publicCatalogStillWorks() throws Exception {
        mvc.perform(get("/api/v1/health")).andExpect(status().isOk());
    }
}
