package com.componentlibrary;

import com.componentlibrary.entity.ComponentSubmission;
import com.componentlibrary.security.TrackingTokenService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.time.Duration;
import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Without TRACKING_TOKEN_SECRET the old anonymous tracking tokens simply stop working. Nothing else depends on the
 * secret: submissions, moderation and the rest of the API are unaffected, and no request ends in a server error.
 */
@SpringBootTest(properties = "app.submissions.token-secret=")
class LegacyTrackingDisabledTest extends SubmissionSupport {

    @Autowired TrackingTokenService tokens;

    @Test
    void theTokenServiceReportsItselfDisabled() {
        assertThat(tokens.isEnabled()).isFalse();
    }

    @Test
    void accountsSubmissionsAndModerationDoNotNeedTheSecret() throws Exception {
        String adaToken = tokenFor(member("ada"));
        String miaToken = tokenFor(moderator("mia"));

        String id = idOf(submitOk(adaToken, submission("no-secret-needed")));

        getAs(SUBMISSIONS + "/" + id + "/status", adaToken).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING"));
        moderate(miaToken, id, "claim").andExpect(status().isOk());
        getAs(API + "/health", null).andExpect(status().isOk());
    }

    @Test
    void aLegacyTokenIsRefusedAsNotFoundNotAsAServerError() throws Exception {
        String adaToken = tokenFor(member("ada"));
        String bobToken = tokenFor(member("bob"));
        String id = idOf(submitOk(adaToken, submission("old-row")));
        // Make it look like a pre-accounts row. Its hash cannot be computed without a secret; any value will do.
        ComponentSubmission stored = submissionRepository.findByPublicId(id).orElseThrow();
        stored.setOwner(null);
        stored.setLegacyUnclaimed(true);
        stored.setTrackingTokenHash("0".repeat(64));
        stored.setTrackingExpiresAt(Instant.now().plus(Duration.ofDays(5)));
        submissionRepository.saveAndFlush(stored);

        String wellFormed = "dlt_" + "A".repeat(43);
        mvc.perform(get(SUBMISSIONS + "/" + id + "/status").header("X-Tracking-Token", wellFormed))
                .andExpect(status().isNotFound());
        mvc.perform(post(SUBMISSIONS + "/" + id + "/claim-legacy").header("X-Tracking-Token", wellFormed)
                        .header("Authorization", "Bearer " + bobToken))
                .andExpect(status().isNotFound());
        assertThat(submissionRepository.findByPublicId(id).orElseThrow().getOwner()).isNull();
    }
}
