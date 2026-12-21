package com.componentlibrary.submission;

import com.componentlibrary.dto.response.SubmissionHistoryResponse;
import com.componentlibrary.dto.response.SubmissionPublicResponse;
import com.componentlibrary.dto.response.SubmissionStatusResponse;
import com.componentlibrary.entity.ComponentSubmission;
import com.componentlibrary.exception.GoneException;
import com.componentlibrary.exception.ResourceNotFoundException;
import com.componentlibrary.exception.UnauthorizedException;
import com.componentlibrary.repository.ComponentSubmissionRepository;
import com.componentlibrary.repository.SubmissionHistoryRepository;
import com.componentlibrary.security.TrackingTokenService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.regex.Pattern;

/**
 * Contributor-facing reads. Access needs BOTH the submission id (a random UUID, never a sequence number) and
 * its tracking token. An unknown id and a wrong token look identical (404), so ids cannot be probed.
 * Whoever holds the token can see the submission's public-facing status: treat it like a password.
 */
@Service
@Transactional(readOnly = true)
public class SubmissionLookupService {

    private static final Pattern UUID_FORMAT =
            Pattern.compile("^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$");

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

    public SubmissionPublicResponse get(String id, String token) {
        return mapper.toPublic(authorize(id, token));
    }

    public SubmissionStatusResponse status(String id, String token) {
        return mapper.toStatus(authorize(id, token));
    }

    public List<SubmissionHistoryResponse> history(String id, String token) {
        ComponentSubmission submission = authorize(id, token);
        return history.findBySubmission_IdOrderByIdAsc(submission.getId()).stream().map(mapper::toPublicHistory).toList();
    }

    private ComponentSubmission authorize(String id, String token) {
        if (!TrackingTokenService.hasValidFormat(token)) {
            throw new UnauthorizedException("A valid tracking token is required");
        }
        ComponentSubmission submission = id == null || !UUID_FORMAT.matcher(id).matches() ? null
                : submissions.findByPublicId(id).orElse(null);
        if (submission == null || !tokens.matches(token, submission.getTrackingTokenHash())) {
            throw new ResourceNotFoundException("Submission not found");
        }
        if (Instant.now().isAfter(submission.getTrackingExpiresAt())) {
            throw new GoneException("This tracking token has expired.");
        }
        return submission;
    }
}
