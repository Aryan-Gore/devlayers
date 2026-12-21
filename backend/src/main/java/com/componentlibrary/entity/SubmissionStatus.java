package com.componentlibrary.entity;

/**
 * Submission lifecycle. DRAFT exists only in the contributor's browser (drafts are saved locally), so a stored
 * submission starts at PENDING. The only legal moves:
 * DRAFT -> PENDING -> UNDER_REVIEW -> APPROVED -> PUBLISHED, and UNDER_REVIEW -> REJECTED.
 */
public enum SubmissionStatus {
    DRAFT, PENDING, UNDER_REVIEW, APPROVED, REJECTED, PUBLISHED;

    public boolean canMoveTo(SubmissionStatus next) {
        return switch (this) {
            case DRAFT -> next == PENDING;
            case PENDING -> next == UNDER_REVIEW;
            case UNDER_REVIEW -> next == APPROVED || next == REJECTED;
            case APPROVED -> next == PUBLISHED;
            case REJECTED, PUBLISHED -> false;
        };
    }

    /** Open submissions: they reserve their slug and are still waiting for a decision or publication. */
    public boolean isOpen() {
        return this == PENDING || this == UNDER_REVIEW || this == APPROVED;
    }
}
