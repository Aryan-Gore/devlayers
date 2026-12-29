package com.componentlibrary.controller;

import com.componentlibrary.dto.request.SubmissionRequest;
import com.componentlibrary.dto.response.SubmissionCreatedResponse;
import com.componentlibrary.dto.response.SubmissionHistoryResponse;
import com.componentlibrary.dto.response.SubmissionPublicResponse;
import com.componentlibrary.dto.response.SubmissionStatusResponse;
import com.componentlibrary.security.AuthUser;
import com.componentlibrary.submission.SubmissionLookupService;
import com.componentlibrary.submission.SubmissionService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Contribution endpoints. Creating, editing and resubmitting need a signed-in account with a verified email;
 * a submission belongs to the account that created it and only that account can read or change it. Size and rate
 * limits are enforced by SubmissionGuardInterceptor before a body is read. The reads are open at the URL level
 * only so that LEGACY submissions (made before accounts existed) can still be read with their tracking token
 * (header, never the URL, so it stays out of access logs); the service decides who may see what.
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
    @PreAuthorize("isAuthenticated()")
    @Operation(summary = "Submit a component for review (signed in, email verified)")
    public ResponseEntity<SubmissionCreatedResponse> create(@AuthenticationPrincipal AuthUser user,
                                                            @RequestBody SubmissionRequest body) {
        return ResponseEntity.status(HttpStatus.CREATED).cacheControl(NO_STORE).body(submissions.create(user, body));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Contributor view of a submission (the owner, or a legacy tracking token)")
    public ResponseEntity<SubmissionPublicResponse> get(@AuthenticationPrincipal AuthUser user, @PathVariable String id,
                                                        @RequestHeader(value = TOKEN_HEADER, required = false) String token) {
        return ResponseEntity.ok().cacheControl(NO_STORE).body(lookup.get(id, token, user));
    }

    @GetMapping("/{id}/status")
    @Operation(summary = "Status of a submission (the owner, or a legacy tracking token)")
    public ResponseEntity<SubmissionStatusResponse> status(@AuthenticationPrincipal AuthUser user,
                                                           @PathVariable String id,
                                                           @RequestHeader(value = TOKEN_HEADER, required = false) String token) {
        return ResponseEntity.ok().cacheControl(NO_STORE).body(lookup.status(id, token, user));
    }

    @GetMapping("/{id}/history")
    @Operation(summary = "Status history without moderator-only notes (the owner, or a legacy tracking token)")
    public ResponseEntity<List<SubmissionHistoryResponse>> history(@AuthenticationPrincipal AuthUser user,
                                                                   @PathVariable String id,
                                                                   @RequestHeader(value = TOKEN_HEADER, required = false) String token) {
        return ResponseEntity.ok().cacheControl(NO_STORE).body(lookup.history(id, token, user));
    }

    @PutMapping(value = "/{id}", consumes = MediaType.APPLICATION_JSON_VALUE)
    @PreAuthorize("isAuthenticated()")
    @Operation(summary = "Edit my submission (only while PENDING or after changes were requested)")
    public ResponseEntity<SubmissionPublicResponse> update(@AuthenticationPrincipal AuthUser user,
                                                           @PathVariable String id,
                                                           @RequestBody SubmissionRequest body) {
        return ResponseEntity.ok().cacheControl(NO_STORE).body(submissions.update(user, id, body));
    }

    @PostMapping("/{id}/resubmit")
    @PreAuthorize("isAuthenticated()")
    @Operation(summary = "CHANGES_REQUESTED -> PENDING: send my edited submission back for review")
    public ResponseEntity<SubmissionStatusResponse> resubmit(@AuthenticationPrincipal AuthUser user,
                                                             @PathVariable String id) {
        return ResponseEntity.ok().cacheControl(NO_STORE).body(submissions.resubmit(user, id));
    }

    @PostMapping("/{id}/claim-legacy")
    @PreAuthorize("isAuthenticated()")
    @Operation(summary = "Link a submission made before accounts existed to my account (needs its tracking token)")
    public ResponseEntity<SubmissionStatusResponse> claimLegacy(@AuthenticationPrincipal AuthUser user,
                                                                @PathVariable String id,
                                                                @RequestHeader(value = TOKEN_HEADER, required = false) String token) {
        return ResponseEntity.ok().cacheControl(NO_STORE).body(submissions.claimLegacy(user, id, token));
    }
}
