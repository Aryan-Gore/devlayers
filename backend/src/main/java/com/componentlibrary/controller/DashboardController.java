package com.componentlibrary.controller;

import com.componentlibrary.account.DashboardService;
import com.componentlibrary.account.FavoriteService;
import com.componentlibrary.dto.response.AccountResponses;
import com.componentlibrary.dto.response.ComponentResponse;
import com.componentlibrary.dto.response.PageResponse;
import com.componentlibrary.security.AuthUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** The signed-in user's own overview, submissions and saved components. Every query is scoped to the caller. */
@RestController
@RequestMapping("/api/v1/dashboard")
@PreAuthorize("isAuthenticated()")
@Tag(name = "Dashboard")
public class DashboardController {

    private static final CacheControl NO_STORE = CacheControl.noStore();

    private final DashboardService dashboard;
    private final FavoriteService favorites;

    public DashboardController(DashboardService dashboard, FavoriteService favorites) {
        this.dashboard = dashboard;
        this.favorites = favorites;
    }

    @GetMapping("/overview")
    @Operation(summary = "Counts of my submissions and saved components")
    public ResponseEntity<AccountResponses.DashboardOverview> overview(@AuthenticationPrincipal AuthUser user) {
        return ResponseEntity.ok().cacheControl(NO_STORE).body(dashboard.overview(user));
    }

    @GetMapping("/submissions")
    @Operation(summary = "My submissions, optionally filtered by status (comma separated)")
    public ResponseEntity<PageResponse<AccountResponses.MySubmission>> submissions(
            @AuthenticationPrincipal AuthUser user,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        return ResponseEntity.ok().cacheControl(NO_STORE).body(dashboard.submissions(user, status, page, size));
    }

    @GetMapping("/favorites")
    @Operation(summary = "My saved components")
    public ResponseEntity<PageResponse<ComponentResponse>> favorites(@AuthenticationPrincipal AuthUser user,
                                                                     @RequestParam(required = false) Integer page,
                                                                     @RequestParam(required = false) Integer size) {
        return ResponseEntity.ok().cacheControl(NO_STORE).body(favorites.list(user, page, size));
    }

    @GetMapping("/favorites/ids")
    @Operation(summary = "Ids of my saved components (to draw the heart icons)")
    public ResponseEntity<AccountResponses.FavoriteIds> favoriteIds(@AuthenticationPrincipal AuthUser user) {
        return ResponseEntity.ok().cacheControl(NO_STORE).body(favorites.ids(user));
    }

    @PostMapping("/favorites/{componentId}")
    @Operation(summary = "Save a component (idempotent)")
    public ResponseEntity<Void> addFavorite(@AuthenticationPrincipal AuthUser user, @PathVariable String componentId) {
        favorites.add(user, componentId);
        return ResponseEntity.noContent().cacheControl(NO_STORE).build();
    }

    @DeleteMapping("/favorites/{componentId}")
    @Operation(summary = "Remove a saved component (idempotent)")
    public ResponseEntity<Void> removeFavorite(@AuthenticationPrincipal AuthUser user, @PathVariable String componentId) {
        favorites.remove(user, componentId);
        return ResponseEntity.noContent().cacheControl(NO_STORE).build();
    }
}
