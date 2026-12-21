package com.componentlibrary.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.time.Instant;

/** Contributor-facing history entry. `feedback` is present only when the moderator wrote it for the contributor. */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record SubmissionHistoryResponse(String previousStatus, String newStatus, String feedback, Instant changedAt) {
}
