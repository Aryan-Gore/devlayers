package com.componentlibrary.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.time.Instant;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record ModerationHistoryEntry(String previousStatus, String newStatus, String feedback, boolean feedbackPublic,
                                     String changedBy, Instant changedAt) {
}
