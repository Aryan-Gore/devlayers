package com.componentlibrary;

import com.componentlibrary.submission.VersionService;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.mock.mockito.SpyBean;
import org.springframework.test.util.AopTestUtils;

import static org.hamcrest.Matchers.hasItem;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.reset;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** A failure in the MIDDLE of publishing (after the component row was written) must undo everything. */
class SubmissionRollbackTest extends SubmissionSupport {

    @SpyBean
    VersionService versionService;

    @Test
    void aFailureAfterTheComponentWasWrittenRollsEverythingBack() throws Exception {
        String adaToken = tokenFor(member("ada"));
        String miaToken = tokenFor(moderator("mia"));
        String id = idOf(submitOk(adaToken, submission("will-roll-back")));
        moderate(miaToken, id, "claim").andExpect(status().isOk());
        moderate(miaToken, id, "approve").andExpect(status().isOk());

        // The bean is a transactional proxy around the spy; stub the spy itself, or the stubbing call would run
        // through the proxy (and its MANDATORY transaction) instead of being recorded.
        VersionService spy = AopTestUtils.getUltimateTargetObject(versionService);
        doThrow(new IllegalStateException("simulated failure while writing the version"))
                .when(spy).recordInitial(any(), any(), any());
        try {
            moderate(miaToken, id, "publish").andExpect(status().isInternalServerError())
                    .andExpect(jsonPath("$.message").value("Something went wrong on our side."));
        } finally {
            reset(spy);
        }

        // nothing public, no orphan component row, submission is still APPROVED and retryable
        assertFalse(components.existsBySlug("will-roll-back"));
        mvc.perform(get(API + "/components/will-roll-back")).andExpect(status().isNotFound());
        getAs(MODERATION + "/" + id, miaToken)
                .andExpect(jsonPath("$.status").value("APPROVED"))
                .andExpect(jsonPath("$.history[*].feedback", hasItem(
                        "Publish failed and was rolled back: an unexpected error occurred (see the server log)")));

        // the retry succeeds
        moderate(miaToken, id, "publish").andExpect(status().isOk());
        mvc.perform(get(API + "/components/will-roll-back")).andExpect(status().isOk());
    }
}
