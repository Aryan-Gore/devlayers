package com.componentlibrary.controller;

import com.componentlibrary.account.ProfileService;
import com.componentlibrary.dto.request.AccountRequests;
import com.componentlibrary.dto.response.AccountResponses;
import com.componentlibrary.dto.response.AuthResponses;
import com.componentlibrary.security.AuthUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/users")
@Tag(name = "Users")
public class UserController {

    private static final CacheControl NO_STORE = CacheControl.noStore();

    private final ProfileService profiles;

    public UserController(ProfileService profiles) {
        this.profiles = profiles;
    }

    @GetMapping("/me")
    @PreAuthorize("isAuthenticated()")
    @Operation(summary = "My account and profile")
    public ResponseEntity<AuthResponses.UserView> me(@AuthenticationPrincipal AuthUser user) {
        return ResponseEntity.ok().cacheControl(NO_STORE).body(profiles.current(user));
    }

    @PutMapping(value = "/me", consumes = MediaType.APPLICATION_JSON_VALUE)
    @PreAuthorize("isAuthenticated()")
    @Operation(summary = "Edit my name, bio, avatar and links (never the role, status, email or username)")
    public ResponseEntity<AuthResponses.UserView> update(@AuthenticationPrincipal AuthUser user,
                                                         @RequestBody AccountRequests.ProfileUpdate body) {
        return ResponseEntity.ok().cacheControl(NO_STORE).body(profiles.update(user, body));
    }

    @GetMapping("/{username}")
    @Operation(summary = "Public profile of a contributor")
    public ResponseEntity<AccountResponses.PublicProfile> publicProfile(@PathVariable String username) {
        return ResponseEntity.ok().cacheControl(NO_STORE).body(profiles.publicProfile(username));
    }
}
