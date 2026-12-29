package com.componentlibrary.moderation;

import com.componentlibrary.account.AuditLogService;
import com.componentlibrary.entity.ComponentSubmission;
import com.componentlibrary.entity.SubmissionHistory;
import com.componentlibrary.entity.SubmissionStatus;
import com.componentlibrary.exception.DuplicateResourceException;
import com.componentlibrary.exception.ForbiddenException;
import com.componentlibrary.exception.InvalidStateTransitionException;
import com.componentlibrary.exception.ResourceNotFoundException;
import com.componentlibrary.exception.ValidationFailedException;
import com.componentlibrary.repository.ComponentSubmissionRepository;
import com.componentlibrary.repository.SubmissionHistoryRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Notes a failed publish attempt in the submission history. It runs in its OWN transaction because the
 * publishing transaction has been rolled back. The submission itself is not touched: it stays APPROVED.
 * Only messages written by this application are stored; anything unexpected is summarized, and the details
 * go to the server log.
 */
@Component
public class PublishFailureRecorder {

    private static final Logger log = LoggerFactory.getLogger(PublishFailureRecorder.class);

    private final ComponentSubmissionRepository submissions;
    private final SubmissionHistoryRepository history;
    private final AuditLogService auditLog;

    public PublishFailureRecorder(ComponentSubmissionRepository submissions, SubmissionHistoryRepository history,
                                  AuditLogService auditLog) {
        this.submissions = submissions;
        this.history = history;
        this.auditLog = auditLog;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void record(String publicId, RuntimeException failure, Actor actor) {
        if (failure instanceof ResourceNotFoundException || failure instanceof InvalidStateTransitionException
                || failure instanceof ForbiddenException) {
            return; // nothing was attempted on an approved submission
        }
        try {
            ComponentSubmission s = submissions.findByPublicId(publicId).orElse(null);
            if (s == null || s.getStatus() != SubmissionStatus.APPROVED) {
                return;
            }
            String message;
            if (failure instanceof DuplicateResourceException || failure instanceof ValidationFailedException) {
                message = failure.getMessage();
                if (failure instanceof ValidationFailedException v && !v.getDetails().isEmpty()) {
                    message += ": " + String.join("; ", v.getDetails());
                }
            } else {
                log.error("Publishing {} failed", publicId, failure);
                message = "an unexpected error occurred (see the server log)";
            }
            String text = "Publish failed and was rolled back: " + message;
            history.save(new SubmissionHistory(s, SubmissionStatus.APPROVED, SubmissionStatus.APPROVED,
                    text.length() > 1000 ? text.substring(0, 1000) : text, false, actor.label(), actor.userId()));
            auditLog.record(actor.userId(), "SUBMISSION_PUBLISH_FAILED", "SUBMISSION", publicId, message);
        } catch (RuntimeException ex) {
            log.warn("Could not record the failed publish of {}", publicId, ex); // never hide the original failure
        }
    }
}
