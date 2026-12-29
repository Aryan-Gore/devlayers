package com.componentlibrary.entity;

import com.componentlibrary.exception.InvalidRequestException;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Submission lifecycle. DRAFT exists only in the contributor's browser (drafts are saved locally), so a stored
 * submission starts at PENDING. The only legal moves:
 * <pre>
 *   DRAFT -> PENDING -> UNDER_REVIEW -> APPROVED -> PUBLISHED
 *                           |-> REJECTED
 *                           |-> CHANGES_REQUESTED -> PENDING   (the contributor edits and resubmits)
 * </pre>
 */
public enum SubmissionStatus {
    DRAFT, PENDING, UNDER_REVIEW, APPROVED, REJECTED, PUBLISHED, CHANGES_REQUESTED;

    public boolean canMoveTo(SubmissionStatus next) {
        return switch (this) {
            case DRAFT -> next == PENDING;
            case PENDING -> next == UNDER_REVIEW;
            case UNDER_REVIEW -> next == APPROVED || next == REJECTED || next == CHANGES_REQUESTED;
            case CHANGES_REQUESTED -> next == PENDING;
            case APPROVED -> next == PUBLISHED;
            case REJECTED, PUBLISHED -> false;
        };
    }

    /** Open submissions: they reserve their slug and are still waiting for a decision, changes or publication. */
    public boolean isOpen() {
        return this == PENDING || this == UNDER_REVIEW || this == APPROVED || this == CHANGES_REQUESTED;
    }

    /** The contributor may edit the content only before a moderator starts reviewing, or after changes were requested. */
    public boolean contributorMayEdit() {
        return this == PENDING || this == CHANGES_REQUESTED;
    }

    /**
     * Parses a comma separated filter such as "PENDING, under_review". Blank means "no filter" (empty list); an
     * unknown name is a client error.
     */
    public static List<SubmissionStatus> parseList(String raw) {
        List<SubmissionStatus> statuses = new ArrayList<>();
        if (raw == null || raw.isBlank()) {
            return statuses;
        }
        for (String part : raw.split(",")) {
            String name = part.trim().toUpperCase(Locale.ROOT);
            if (name.isEmpty()) {
                continue;
            }
            try {
                statuses.add(valueOf(name));
            } catch (IllegalArgumentException ex) {
                throw new InvalidRequestException("status must be one or more of PENDING, UNDER_REVIEW, APPROVED, "
                        + "CHANGES_REQUESTED, REJECTED, PUBLISHED (comma separated)");
            }
        }
        return statuses;
    }
}
