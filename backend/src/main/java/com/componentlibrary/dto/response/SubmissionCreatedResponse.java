package com.componentlibrary.dto.response;

import java.time.Instant;

/**
 * Returned when a signed-in, verified contributor creates a submission. The submission belongs to that account:
 * there is no tracking token any more (legacy tokens only exist for submissions made before accounts did).
 */
public record SubmissionCreatedResponse(String id, String status, String slug, Instant submittedAt) {
}
