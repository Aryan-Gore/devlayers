package com.componentlibrary.controller;

import com.componentlibrary.account.AdminUserService;
import com.componentlibrary.dto.request.AccountRequests;
import com.componentlibrary.dto.response.AccountResponses;
import com.componentlibrary.dto.response.PageResponse;
import com.componentlibrary.security.AuthUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** User administration: ADMIN accounts only (URL rule, this annotation, and the rules inside AdminUserService). */
@RestController
@RequestMapping("/api/v1/admin/users")
@PreAuthorize("hasRole('ADMIN')")
@Tag(name = "Administration")
public class AdminUserController {

    private static final CacheControl NO_STORE = CacheControl.noStore();

    private final AdminUserService users;

    public AdminUserController(AdminUserService users) {
        this.users = users;
    }

    @GetMapping
    @Operation(summary = "List and search users (username, email or name), filter by role and status")
    public ResponseEntity<PageResponse<AccountResponses.AdminUser>> list(@RequestParam(required = false) String search,
                                                                         @RequestParam(required = false) String role,
                                                                         @RequestParam(required = false) String status,
                                                                         @RequestParam(required = false) Integer page,
                                                                         @RequestParam(required = false) Integer size) {
        return ResponseEntity.ok().cacheControl(NO_STORE).body(users.list(search, role, status, page, size));
    }

    @GetMapping("/{id}")
    @Operation(summary = "One user with submission counts and active sessions")
    public ResponseEntity<AccountResponses.AdminUserDetail> detail(@PathVariable Long id) {
        return ResponseEntity.ok().cacheControl(NO_STORE).body(users.detail(id));
    }

    @PatchMapping(value = "/{id}/status", consumes = MediaType.APPLICATION_JSON_VALUE)
    @Operation(summary = "Suspend or reactivate an account (ends all of its sessions when suspending)")
    public ResponseEntity<AccountResponses.AdminUser> status(@AuthenticationPrincipal AuthUser admin,
                                                             @PathVariable Long id,
                                                             @RequestBody AccountRequests.StatusChange body) {
        return ResponseEntity.ok().cacheControl(NO_STORE).body(users.changeStatus(admin, id, body));
    }

    @PatchMapping(value = "/{id}/role", consumes = MediaType.APPLICATION_JSON_VALUE)
    @Operation(summary = "Make a user a MODERATOR, or back to USER (never ADMIN, never yourself)")
    public ResponseEntity<AccountResponses.AdminUser> role(@AuthenticationPrincipal AuthUser admin,
                                                           @PathVariable Long id,
                                                           @RequestBody AccountRequests.RoleChange body) {
        return ResponseEntity.ok().cacheControl(NO_STORE).body(users.changeRole(admin, id, body));
    }
}
