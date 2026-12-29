package com.componentlibrary.entity;

import com.componentlibrary.exception.InvalidRequestException;
import com.componentlibrary.exception.InvalidStateTransitionException;
import org.junit.jupiter.api.Test;

import java.util.List;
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
            SubmissionStatus.UNDER_REVIEW, Set.of(SubmissionStatus.APPROVED, SubmissionStatus.REJECTED,
                    SubmissionStatus.CHANGES_REQUESTED),
            SubmissionStatus.CHANGES_REQUESTED, Set.of(SubmissionStatus.PENDING),
            SubmissionStatus.APPROVED, Set.of(SubmissionStatus.PUBLISHED),
            SubmissionStatus.REJECTED, Set.of(),
            SubmissionStatus.PUBLISHED, Set.of());

    @Test
    void everyStatusIsCoveredByTheTable() {
        assertEquals(Set.of(SubmissionStatus.values()), ALLOWED.keySet(),
                "a new status needs a row in this table (and a decision about its transitions)");
    }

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
    void askingForChangesKeepsTheSlugReservedUntilTheContributorResubmits() {
        ComponentSubmission submission = new ComponentSubmission();
        submission.setActiveSlug("my-slug");
        submission.moveTo(SubmissionStatus.UNDER_REVIEW);
        submission.moveTo(SubmissionStatus.CHANGES_REQUESTED);
        assertEquals("my-slug", submission.getActiveSlug());
        submission.moveTo(SubmissionStatus.PENDING);
        assertEquals("my-slug", submission.getActiveSlug());
        assertEquals(SubmissionStatus.PENDING, submission.getStatus());
    }

    @Test
    void openStatesAreTheOnesThatReserveASlug() {
        assertTrue(SubmissionStatus.PENDING.isOpen());
        assertTrue(SubmissionStatus.UNDER_REVIEW.isOpen());
        assertTrue(SubmissionStatus.APPROVED.isOpen());
        assertTrue(SubmissionStatus.CHANGES_REQUESTED.isOpen());
        assertFalse(SubmissionStatus.REJECTED.isOpen());
        assertFalse(SubmissionStatus.PUBLISHED.isOpen());
    }

    @Test
    void aContributorMayEditOnlyBeforeReviewStartsOrAfterChangesWereRequested() {
        for (SubmissionStatus status : SubmissionStatus.values()) {
            boolean expected = status == SubmissionStatus.PENDING || status == SubmissionStatus.CHANGES_REQUESTED;
            assertEquals(expected, status.contributorMayEdit(), status.name());
        }
    }

    @Test
    void statusFiltersAreParsedLeniently() {
        assertEquals(List.of(), SubmissionStatus.parseList(null));
        assertEquals(List.of(), SubmissionStatus.parseList("   "));
        assertEquals(List.of(SubmissionStatus.PENDING, SubmissionStatus.UNDER_REVIEW,
                        SubmissionStatus.CHANGES_REQUESTED),
                SubmissionStatus.parseList(" pending , UNDER_REVIEW,,changes_requested "));
    }

    @Test
    void anUnknownStatusInAFilterIsAClientError() {
        InvalidRequestException error = assertThrows(InvalidRequestException.class,
                () -> SubmissionStatus.parseList("PENDING,SHIPPED"));
        assertTrue(error.getMessage().contains("CHANGES_REQUESTED"), error.getMessage());
    }
}
