package com.componentlibrary.submission;

import com.componentlibrary.dto.response.SubmissionHistoryResponse;
import com.componentlibrary.dto.response.SubmissionPublicResponse;
import com.componentlibrary.dto.response.SubmissionStatusResponse;
import com.componentlibrary.entity.ComponentSubmission;
import com.componentlibrary.entity.SubmissionHistory;
import com.componentlibrary.exception.GoneException;
import com.componentlibrary.exception.ResourceNotFoundException;
import com.componentlibrary.exception.UnauthorizedException;
import com.componentlibrary.repository.ComponentSubmissionRepository;
import com.componentlibrary.repository.SubmissionHistoryRepository;
import com.componentlibrary.security.AuthUser;
import com.componentlibrary.security.TrackingTokenService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;

/**
 * Contributor-facing reads. A submission made with an account can be read ONLY by that account. A legacy
 * submission (made before accounts existed, never linked to one) is still read with its tracking token. In every
 * other case the answer is the same 404 as for an id that does not exist, so ids cannot be probed:
 * an anonymous caller without a usable token is asked to sign in (401) before anything is looked up.
 */
@Service
@Transactional(readOnly = true)
public class SubmissionLookupService {

    private final ComponentSubmissionRepository submissions;
    private final SubmissionHistoryRepository history;
    private final TrackingTokenService tokens;
    private final SubmissionMapper mapper;

    public SubmissionLookupService(ComponentSubmissionRepository submissions, SubmissionHistoryRepository history,
                                   TrackingTokenService tokens, SubmissionMapper mapper) {
        this.submissions = submissions;
        this.history = history;
        this.tokens = tokens;
        this.mapper = mapper;
    }

    public SubmissionPublicResponse get(String id, String token, AuthUser caller) {
        return mapper.toPublic(authorize(id, token, caller));
    }

    public SubmissionStatusResponse status(String id, String token, AuthUser caller) {
        return mapper.toStatus(authorize(id, token, caller));
    }

    /**
     * The contributor's history: only the status changes and the feedback written for them. Internal entries
     * (a failed publish attempt, a moderator's private note) are dropped.
     */
    public List<SubmissionHistoryResponse> history(String id, String token, AuthUser caller) {
        ComponentSubmission submission = authorize(id, token, caller);
        return history.findBySubmission_IdOrderByIdAsc(submission.getId()).stream()
                .filter(SubmissionLookupService::visibleToContributor)
                .map(mapper::toPublicHistory)
                .toList();
    }

    private static boolean visibleToContributor(SubmissionHistory entry) {
        boolean statusChanged = entry.getPreviousStatus() != entry.getNewStatus();
        return statusChanged || entry.isFeedbackPublic();
    }

    private ComponentSubmission authorize(String id, String token, AuthUser caller) {
        ComponentSubmission submission = SubmissionIds.isValid(id) ? submissions.findByPublicId(id).orElse(null) : null;

        // 1. the owner, signed in
        if (caller != null && submission != null && submission.getOwner() != null
                && submission.getOwner().getId().equals(caller.id())) {
            return submission;
        }

        // 2. legacy submissions: the tracking token
        if (!TrackingTokenService.hasValidFormat(token)) {
            if (caller == null) {
                throw new UnauthorizedException("Sign in to see your submissions.");
            }
            throw new ResourceNotFoundException("Submission not found");
        }
        if (submission == null || !submission.isLegacyUnclaimed() || submission.getOwner() != null
                || !tokens.isEnabled() || !tokens.matches(token, submission.getTrackingTokenHash())) {
            throw new ResourceNotFoundException("Submission not found");
        }
        if (Instant.now().isAfter(submission.getTrackingExpiresAt())) {
            throw new GoneException("This tracking token has expired.");
        }
        return submission;
    }
}
