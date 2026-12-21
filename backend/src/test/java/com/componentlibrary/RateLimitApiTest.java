package com.componentlibrary;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Tight limits (2 submissions, 3 status lookups) so the 429 paths can be reached. */
@SpringBootTest(properties = {"app.rate-limit.submit.limit=2", "app.rate-limit.status.limit=3"})
class RateLimitApiTest extends SubmissionSupport {

    @Test
    void submissionsAreRateLimitedPerClient() throws Exception {
        submitOk(submission("rl-one"));
        submitOk(submission("rl-two"));
        submit(submission("rl-three")).andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"));
        assertEquals(2, submissionRepository.count());
    }

    @Test
    void statusLookupIsRateLimitedSoTokensCannotBeGuessed() throws Exception {
        String wrong = "dlt_" + "B".repeat(43);
        String id = "00000000-0000-0000-0000-000000000000";
        for (int i = 0; i < 3; i++) {
            mvc.perform(trackingGet(SUBMISSIONS + "/" + id + "/status", wrong)).andExpect(status().isNotFound());
        }
        mvc.perform(trackingGet(SUBMISSIONS + "/" + id + "/status", wrong)).andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"));
    }

    @Test
    void repeatedWrongModeratorTokensAreBlocked() throws Exception {
        for (int i = 0; i < 10; i++) {
            mvc.perform(get(MODERATION).header("X-Moderator-Token", "wrong-" + i)).andExpect(status().isUnauthorized());
        }
        // blocked now, even with the right token, until the window passes
        mvc.perform(moderatorGet(MODERATION)).andExpect(status().isTooManyRequests());
    }
}
