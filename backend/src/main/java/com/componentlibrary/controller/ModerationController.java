package com.componentlibrary.controller;

import com.componentlibrary.dto.request.ReviewRequest;
import com.componentlibrary.dto.response.ModerationCounts;
import com.componentlibrary.dto.response.ModerationDetail;
import com.componentlibrary.dto.response.ModerationSummary;
import com.componentlibrary.dto.response.PageResponse;
import com.componentlibrary.dto.response.PublishResult;
import com.componentlibrary.moderation.ModerationService;
import com.componentlibrary.security.ModeratorAccessInterceptor;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Moderator API. Access (shared secret, size limit, hidden-when-disabled) is enforced before this runs. */
@RestController
@RequestMapping("/api/v1/moderation")
@Tag(name = "Moderation")
public class ModerationController {

    private static final CacheControl NO_STORE = CacheControl.noStore();
    private static final String ACTOR = ModeratorAccessInterceptor.ACTOR_ATTRIBUTE;

    private final ModerationService moderation;

    public ModerationController(ModerationService moderation) {
        this.moderation = moderation;
    }

    @GetMapping("/submissions")
    @Operation(summary = "Moderation queue: database-level search, filters, sort and pagination")
    public ResponseEntity<PageResponse<ModerationSummary>> list(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String sort,
            @RequestParam(required = false) String direction,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        return ResponseEntity.ok().cacheControl(NO_STORE)
                .body(moderation.list(status, category, search, sort, direction, page, size));
    }

    @GetMapping("/submissions/counts")
    @Operation(summary = "Number of submissions per status")
    public ResponseEntity<ModerationCounts> counts() {
        return ResponseEntity.ok().cacheControl(NO_STORE).body(moderation.counts());
    }

    @GetMapping("/submissions/{id}")
    @Operation(summary = "One submission with code, validation problems and full history")
    public ResponseEntity<ModerationDetail> detail(@PathVariable String id) {
        return ResponseEntity.ok().cacheControl(NO_STORE).body(moderation.detail(id));
    }

    @PostMapping("/submissions/{id}/claim")
    @Operation(summary = "PENDING -> UNDER_REVIEW")
    public ResponseEntity<ModerationDetail> claim(@PathVariable String id,
                                                  @RequestBody(required = false) ReviewRequest body,
                                                  @RequestAttribute(name = ACTOR, required = false) String actor) {
        return ResponseEntity.ok().cacheControl(NO_STORE).body(moderation.claim(id, body, actorOrDefault(actor)));
    }

    @PostMapping("/submissions/{id}/approve")
    @Operation(summary = "UNDER_REVIEW -> APPROVED (not public yet)")
    public ResponseEntity<ModerationDetail> approve(@PathVariable String id,
                                                    @RequestBody(required = false) ReviewRequest body,
                                                    @RequestAttribute(name = ACTOR, required = false) String actor) {
        return ResponseEntity.ok().cacheControl(NO_STORE).body(moderation.approve(id, body, actorOrDefault(actor)));
    }

    @PostMapping("/submissions/{id}/reject")
    @Operation(summary = "UNDER_REVIEW -> REJECTED with a reason the contributor will see")
    public ResponseEntity<ModerationDetail> reject(@PathVariable String id,
                                                   @RequestBody(required = false) ReviewRequest body,
                                                   @RequestAttribute(name = ACTOR, required = false) String actor) {
        return ResponseEntity.ok().cacheControl(NO_STORE).body(moderation.reject(id, body, actorOrDefault(actor)));
    }

    @PostMapping("/submissions/{id}/publish")
    @Operation(summary = "APPROVED -> PUBLISHED: transactionally creates the public component and its version")
    public ResponseEntity<PublishResult> publish(@PathVariable String id,
                                                 @RequestBody(required = false) ReviewRequest body,
                                                 @RequestAttribute(name = ACTOR, required = false) String actor) {
        return ResponseEntity.ok().cacheControl(NO_STORE).body(moderation.publish(id, body, actorOrDefault(actor)));
    }

    private static String actorOrDefault(String actor) {
        return actor == null ? "moderator" : actor;
    }
}
