package com.componentlibrary.controller;

import com.componentlibrary.dto.request.SubmissionRequest;
import com.componentlibrary.dto.response.SubmissionCreatedResponse;
import com.componentlibrary.dto.response.SubmissionHistoryResponse;
import com.componentlibrary.dto.response.SubmissionPublicResponse;
import com.componentlibrary.dto.response.SubmissionStatusResponse;
import com.componentlibrary.submission.SubmissionLookupService;
import com.componentlibrary.submission.SubmissionService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Public contribution endpoints. Size, rate limit and "feature enabled" are enforced by
 * SubmissionGuardInterceptor before the body is read. Reads need the id AND the tracking token (header, never
 * the URL, so it stays out of access logs).
 */
@RestController
@RequestMapping("/api/v1/submissions")
@Tag(name = "Submissions")
public class SubmissionController {

    private static final CacheControl NO_STORE = CacheControl.noStore();
    private static final String TOKEN_HEADER = "X-Tracking-Token";

    private final SubmissionService submissions;
    private final SubmissionLookupService lookup;

    public SubmissionController(SubmissionService submissions, SubmissionLookupService lookup) {
        this.submissions = submissions;
        this.lookup = lookup;
    }

    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    @Operation(summary = "Submit a component for review (returns the tracking token once)")
    public ResponseEntity<SubmissionCreatedResponse> create(@RequestBody SubmissionRequest body) {
        return ResponseEntity.status(HttpStatus.CREATED).cacheControl(NO_STORE).body(submissions.create(body));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Contributor view of a submission (tracking token required)")
    public ResponseEntity<SubmissionPublicResponse> get(@PathVariable String id,
                                                        @RequestHeader(value = TOKEN_HEADER, required = false) String token) {
        return ResponseEntity.ok().cacheControl(NO_STORE).body(lookup.get(id, token));
    }

    @GetMapping("/{id}/status")
    @Operation(summary = "Status of a submission (tracking token required)")
    public ResponseEntity<SubmissionStatusResponse> status(@PathVariable String id,
                                                           @RequestHeader(value = TOKEN_HEADER, required = false) String token) {
        return ResponseEntity.ok().cacheControl(NO_STORE).body(lookup.status(id, token));
    }

    @GetMapping("/{id}/history")
    @Operation(summary = "Status history of a submission, without moderator-only notes (tracking token required)")
    public ResponseEntity<List<SubmissionHistoryResponse>> history(@PathVariable String id,
                                                                   @RequestHeader(value = TOKEN_HEADER, required = false) String token) {
        return ResponseEntity.ok().cacheControl(NO_STORE).body(lookup.history(id, token));
    }
}
