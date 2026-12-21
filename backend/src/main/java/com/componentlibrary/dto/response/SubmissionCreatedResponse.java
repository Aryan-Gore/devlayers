package com.componentlibrary.dto.response;

import java.time.Instant;

/**
 * Returned once, when the submission is created. `trackingToken` is shown only here and cannot be recovered
 * later (only its hash is stored).
 */
public record SubmissionCreatedResponse(String id, String status, String slug, String trackingToken,
                                        Instant trackingExpiresAt, Instant submittedAt) {
}
