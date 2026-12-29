package com.componentlibrary;

import com.componentlibrary.entity.ComponentSubmission;
import com.componentlibrary.entity.Role;
import com.componentlibrary.security.TrackingTokenService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.time.Duration;
import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Submissions made before accounts existed ("legacy"): never assigned to anybody automatically, still readable with
 * their tracking token, and linkable to ONE verified account by whoever holds that token.
 */
class LegacySubmissionTest extends SubmissionSupport {

    @Autowired TrackingTokenService tokens;
    @Autowired JdbcTemplate jdbc;

    private String adaToken;
    private String bobToken;
    private String carolToken;

    private record Legacy(String id, String token) {
    }

    @BeforeEach
    void people() {
        adaToken = tokenFor(member("ada"));
        bobToken = tokenFor(member("bob"));
        carolToken = tokenFor(member("carol"));
    }

    /** Turns a normal submission into one that looks like a Phase 5 row: no owner, a tracking token, "unclaimed". */
    private Legacy legacy(String slug, Instant expires) throws Exception {
        String id = idOf(submitOk(adaToken, submission(slug)));
        String raw = tokens.generate();
        ComponentSubmission stored = submissionRepository.findByPublicId(id).orElseThrow();
        stored.setOwner(null);
        stored.setLegacyUnclaimed(true);
        stored.setTrackingExpiresAt(expires);
        submissionRepository.saveAndFlush(stored);
        // the hash column is insert-only in the entity (nothing in the app may change it), so a Phase 5 row is
        // reproduced with SQL
        jdbc.update("update component_submissions set tracking_token_hash = ? where public_id = ?",
                tokens.hash(raw), id);
        return new Legacy(id, raw);
    }

    private Legacy legacy(String slug) throws Exception {
        return legacy(slug, Instant.now().plus(Duration.ofDays(5)));
    }

    private ResultActions withToken(String path, String trackingToken, String bearer) throws Exception {
        MockHttpServletRequestBuilder request = get(path);
        if (trackingToken != null) {
            request.header("X-Tracking-Token", trackingToken);
        }
        if (bearer != null) {
            request.header("Authorization", "Bearer " + bearer);
        }
        return mvc.perform(request);
    }

    private ResultActions claim(String id, String trackingToken, String bearer) throws Exception {
        MockHttpServletRequestBuilder request = post(SUBMISSIONS + "/" + id + "/claim-legacy");
        if (trackingToken != null) {
            request.header("X-Tracking-Token", trackingToken);
        }
        if (bearer != null) {
            request.header("Authorization", "Bearer " + bearer);
        }
        return mvc.perform(request);
    }

    // ---------------------------------------------------------------- reading with the token

    @Test
    void aLegacySubmissionIsStillReadableWithItsTrackingToken() throws Exception {
        Legacy old = legacy("old-one");

        withToken(SUBMISSIONS + "/" + old.id() + "/status", old.token(), null).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING"))
                .andExpect(jsonPath("$.legacy").value(true))
                .andExpect(jsonPath("$.canEdit").value(false))             // it has no owner yet: claim it first
                .andExpect(jsonPath("$.trackingExpiresAt").exists());
        withToken(SUBMISSIONS + "/" + old.id(), old.token(), null).andExpect(status().isOk());
        withToken(SUBMISSIONS + "/" + old.id() + "/history", old.token(), null).andExpect(status().isOk());
        // signed-in or not makes no difference to a token holder
        withToken(SUBMISSIONS + "/" + old.id() + "/status", old.token(), bobToken).andExpect(status().isOk());
    }

    @Test
    void aWrongTokenLooksLikeAnUnknownIdAndAMissingOneAsksForSignIn() throws Exception {
        Legacy old = legacy("old-two");
        Legacy other = legacy("old-three");

        withToken(SUBMISSIONS + "/" + old.id() + "/status", other.token(), null).andExpect(status().isNotFound());
        withToken(SUBMISSIONS + "/" + old.id() + "/status", "dlt_" + "A".repeat(43), null).andExpect(status().isNotFound());
        withToken(SUBMISSIONS + "/" + old.id() + "/status", null, null).andExpect(status().isUnauthorized());
        withToken(SUBMISSIONS + "/" + old.id() + "/status", "not-a-token", null).andExpect(status().isUnauthorized());
        withToken(SUBMISSIONS + "/" + old.id() + "/status", null, bobToken).andExpect(status().isNotFound());
    }

    @Test
    void anExpiredTrackingTokenIsGone() throws Exception {
        Legacy old = legacy("old-four", Instant.now().minusSeconds(60));

        withToken(SUBMISSIONS + "/" + old.id() + "/status", old.token(), null).andExpect(status().isGone())
                .andExpect(jsonPath("$.message").value("This tracking token has expired."));
    }

    // ---------------------------------------------------------------- claiming

    @Test
    void aVerifiedAccountThatHoldsTheTokenCanClaimTheSubmissionOnce() throws Exception {
        Legacy old = legacy("claim-me");

        claim(old.id(), old.token(), bobToken).andExpect(status().isOk())
                .andExpect(jsonPath("$.legacy").value(false))
                .andExpect(jsonPath("$.canEdit").value(true))
                .andExpect(jsonPath("$.status").value("PENDING"));

        // it now belongs to bob and to nobody else, and the token is dead
        assertThat(submissionRepository.countByOwner_Id(users.findByUsername("bob").orElseThrow().getId())).isEqualTo(1);
        withToken(SUBMISSIONS + "/" + old.id() + "/status", null, bobToken).andExpect(status().isOk());
        withToken(SUBMISSIONS + "/" + old.id() + "/status", null, carolToken).andExpect(status().isNotFound());
        withToken(SUBMISSIONS + "/" + old.id() + "/status", old.token(), carolToken).andExpect(status().isNotFound());
        withToken(SUBMISSIONS + "/" + old.id() + "/status", old.token(), null).andExpect(status().isNotFound());
        claim(old.id(), old.token(), carolToken).andExpect(status().isNotFound());       // not a second time
        assertThat(audits("SUBMISSION_LEGACY_CLAIMED")).hasSize(1);

        // and bob can now edit it like any of his own submissions
        putAs(SUBMISSIONS + "/" + old.id(), bobToken, submission("claim-me")).andExpect(status().isOk());
        putAs(SUBMISSIONS + "/" + old.id(), carolToken, submission("claim-me")).andExpect(status().isNotFound());
    }

    @Test
    void claimingNeedsASignedInVerifiedAccountAndTheRightToken() throws Exception {
        Legacy old = legacy("claim-rules");
        String unverifiedToken = tokenFor(createUser("una", Role.USER, false));

        claim(old.id(), old.token(), null).andExpect(status().isUnauthorized());
        claim(old.id(), old.token(), unverifiedToken).andExpect(status().isForbidden());
        // a missing or malformed token is a client error (400), not 401: the web app must not sign the user out
        claim(old.id(), null, bobToken).andExpect(status().isBadRequest());
        claim(old.id(), "not-a-token", bobToken).andExpect(status().isBadRequest());
        // a well formed but wrong token looks like an unknown submission
        claim(old.id(), "dlt_" + "A".repeat(43), bobToken).andExpect(status().isNotFound());
        claim("00000000-0000-0000-0000-000000000000", old.token(), bobToken).andExpect(status().isNotFound());

        assertThat(submissionRepository.findByPublicId(old.id()).orElseThrow().isLegacyUnclaimed()).isTrue();
        assertThat(audits("SUBMISSION_LEGACY_CLAIMED")).isEmpty();
    }

    @Test
    void anExpiredTokenCannotClaim() throws Exception {
        Legacy old = legacy("claim-expired", Instant.now().minusSeconds(60));

        claim(old.id(), old.token(), bobToken).andExpect(status().isGone());
        assertThat(submissionRepository.findByPublicId(old.id()).orElseThrow().getOwner()).isNull();
    }

    @Test
    void anAccountOwnedSubmissionCannotBeClaimedWithAMadeUpToken() throws Exception {
        String id = idOf(submitOk(adaToken, submission("already-owned")));

        claim(id, "dlt_" + "B".repeat(43), bobToken).andExpect(status().isNotFound());
        assertThat(submissionRepository.countByOwner_Id(users.findByUsername("ada").orElseThrow().getId())).isEqualTo(1);
    }

    @Test
    void nothingIsAssignedToAnAccountWithoutTheToken() throws Exception {
        Legacy old = legacy("unassigned");

        // no account, whatever its role, sees or owns it through the contributor endpoints
        String adminToken = tokenFor(administrator("root-user"));
        withToken(SUBMISSIONS + "/" + old.id() + "/status", null, adminToken).andExpect(status().isNotFound());
        withToken(SUBMISSIONS + "/" + old.id() + "/status", null, adaToken).andExpect(status().isNotFound());
        assertThat(submissionRepository.findByPublicId(old.id()).orElseThrow().getOwner()).isNull();
        assertThat(submissionRepository.findByPublicId(old.id()).orElseThrow().isLegacyUnclaimed()).isTrue();
    }
}
