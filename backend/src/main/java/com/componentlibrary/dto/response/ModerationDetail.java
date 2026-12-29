package com.componentlibrary.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.time.Instant;
import java.util.List;

/**
 * Everything a moderator needs. The code is loaded only for this single-submission view. `contributor` is the
 * account that submitted it (public facts only, never an email address); it is null for legacy submissions.
 * `rejectionReason` is the latest feedback written for the contributor (a rejection or the requested changes).
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ModerationDetail(String id, String name, String slug, String description, String category,
                               String author, String license, String previewType, List<String> frameworks,
                               List<String> tags, String status, String updatesSlug, String versionBump,
                               String versionDescription, String claimedBy, boolean claimedByMe,
                               boolean ownSubmission, boolean legacy, ContributorInfo contributor,
                               Instant submittedAt, Instant updatedAt, Instant reviewedAt, Instant publishedAt,
                               String rejectionReason, boolean publiclyVisible, String publishedSlug,
                               List<String> validationProblems, List<String> warnings, CodeResponse code,
                               List<ModerationHistoryEntry> history) {

    /** What a moderator may know about the person behind a submission. */
    public record ContributorInfo(String username, String fullName, Instant memberSince, long submissions,
                                  long published) {
    }
}
