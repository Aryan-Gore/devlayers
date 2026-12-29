package com.componentlibrary.controller;

import com.componentlibrary.dto.request.ReviewRequest;
import com.componentlibrary.dto.response.ModerationCounts;
import com.componentlibrary.dto.response.ModerationDetail;
import com.componentlibrary.dto.response.ModerationSummary;
import com.componentlibrary.dto.response.PageResponse;
import com.componentlibrary.dto.response.PublishResult;
import com.componentlibrary.moderation.Actor;
import com.componentlibrary.moderation.ModerationService;
import com.componentlibrary.security.AuthUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Moderator API: MODERATOR and ADMIN accounts only (the URL rule in SecurityConfig and the annotation below say
 * the same thing; the role is read from the database on every request). The actor recorded in the history is the
 * authenticated account, never something the request says.
 */
@RestController
@RequestMapping("/api/v1/moderation")
@PreAuthorize("hasAnyRole('MODERATOR','ADMIN')")
@Tag(name = "Moderation")
public class ModerationController {

    private static final CacheControl NO_STORE = CacheControl.noStore();

    private final ModerationService moderation;

    public ModerationController(ModerationService moderation) {
        this.moderation = moderation;
    }

    @GetMapping("/submissions")
    @Operation(summary = "Moderation queue: database-level search, filters (status may list several), sort and pagination")
    public ResponseEntity<PageResponse<ModerationSummary>> list(
            @AuthenticationPrincipal AuthUser user,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String sort,
            @RequestParam(required = false) String direction,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        return ResponseEntity.ok().cacheControl(NO_STORE)
                .body(moderation.list(Actor.of(user), status, category, search, sort, direction, page, size));
    }

    @GetMapping("/submissions/counts")
    @Operation(summary = "Number of submissions per status")
    public ResponseEntity<ModerationCounts> counts() {
        return ResponseEntity.ok().cacheControl(NO_STORE).body(moderation.counts());
    }

    @GetMapping("/submissions/{id}")
    @Operation(summary = "One submission with code, contributor, validation problems and full history")
    public ResponseEntity<ModerationDetail> detail(@AuthenticationPrincipal AuthUser user, @PathVariable String id) {
        return ResponseEntity.ok().cacheControl(NO_STORE).body(moderation.detail(Actor.of(user), id));
    }

    @PostMapping("/submissions/{id}/claim")
    @Operation(summary = "PENDING -> UNDER_REVIEW (you now hold the review)")
    public ResponseEntity<ModerationDetail> claim(@AuthenticationPrincipal AuthUser user, @PathVariable String id,
                                                  @RequestBody(required = false) ReviewRequest body) {
        return ResponseEntity.ok().cacheControl(NO_STORE).body(moderation.claim(Actor.of(user), id, body));
    }

    @PostMapping("/submissions/{id}/approve")
    @Operation(summary = "UNDER_REVIEW -> APPROVED (not public yet)")
    public ResponseEntity<ModerationDetail> approve(@AuthenticationPrincipal AuthUser user, @PathVariable String id,
                                                    @RequestBody(required = false) ReviewRequest body) {
        return ResponseEntity.ok().cacheControl(NO_STORE).body(moderation.approve(Actor.of(user), id, body));
    }

    @PostMapping("/submissions/{id}/reject")
    @Operation(summary = "UNDER_REVIEW -> REJECTED with a reason the contributor will see")
    public ResponseEntity<ModerationDetail> reject(@AuthenticationPrincipal AuthUser user, @PathVariable String id,
                                                   @RequestBody(required = false) ReviewRequest body) {
        return ResponseEntity.ok().cacheControl(NO_STORE).body(moderation.reject(Actor.of(user), id, body));
    }

    @PostMapping("/submissions/{id}/request-changes")
    @Operation(summary = "UNDER_REVIEW -> CHANGES_REQUESTED with the changes the contributor must make")
    public ResponseEntity<ModerationDetail> requestChanges(@AuthenticationPrincipal AuthUser user,
                                                           @PathVariable String id,
                                                           @RequestBody(required = false) ReviewRequest body) {
        return ResponseEntity.ok().cacheControl(NO_STORE).body(moderation.requestChanges(Actor.of(user), id, body));
    }

    @PostMapping("/submissions/{id}/publish")
    @Operation(summary = "APPROVED -> PUBLISHED: transactionally creates the public component and its version")
    public ResponseEntity<PublishResult> publish(@AuthenticationPrincipal AuthUser user, @PathVariable String id,
                                                 @RequestBody(required = false) ReviewRequest body) {
        return ResponseEntity.ok().cacheControl(NO_STORE).body(moderation.publish(Actor.of(user), id, body));
    }
}
