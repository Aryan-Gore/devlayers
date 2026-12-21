package com.componentlibrary.entity;

import com.componentlibrary.exception.InvalidStateTransitionException;
import org.junit.jupiter.api.Test;

import java.util.Map;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class SubmissionStatusTest {

    private static final Map<SubmissionStatus, Set<SubmissionStatus>> ALLOWED = Map.of(
            SubmissionStatus.DRAFT, Set.of(SubmissionStatus.PENDING),
            SubmissionStatus.PENDING, Set.of(SubmissionStatus.UNDER_REVIEW),
            SubmissionStatus.UNDER_REVIEW, Set.of(SubmissionStatus.APPROVED, SubmissionStatus.REJECTED),
            SubmissionStatus.APPROVED, Set.of(SubmissionStatus.PUBLISHED),
            SubmissionStatus.REJECTED, Set.of(),
            SubmissionStatus.PUBLISHED, Set.of());

    @Test
    void onlyTheDocumentedTransitionsAreAllowed() {
        for (SubmissionStatus from : SubmissionStatus.values()) {
            for (SubmissionStatus to : SubmissionStatus.values()) {
                assertEquals(ALLOWED.get(from).contains(to), from.canMoveTo(to), from + " -> " + to);
            }
        }
    }

    @Test
    void closingASubmissionReleasesItsSlug() {
        ComponentSubmission submission = new ComponentSubmission();
        submission.setActiveSlug("my-slug");
        submission.moveTo(SubmissionStatus.UNDER_REVIEW);
        assertEquals("my-slug", submission.getActiveSlug());
        submission.moveTo(SubmissionStatus.REJECTED);
        assertNull(submission.getActiveSlug());
        assertThrows(InvalidStateTransitionException.class, () -> submission.moveTo(SubmissionStatus.PUBLISHED));
    }

    @Test
    void openStatesAreTheOnesThatReserveASlug() {
        assertTrue(SubmissionStatus.PENDING.isOpen());
        assertTrue(SubmissionStatus.APPROVED.isOpen());
        assertFalse(SubmissionStatus.REJECTED.isOpen());
        assertFalse(SubmissionStatus.PUBLISHED.isOpen());
    }
}
