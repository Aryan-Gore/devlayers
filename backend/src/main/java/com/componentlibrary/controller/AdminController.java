package com.componentlibrary.controller;

import com.componentlibrary.account.AdminCategoryService;
import com.componentlibrary.account.AdminStatsService;
import com.componentlibrary.dto.request.AccountRequests;
import com.componentlibrary.dto.response.AccountResponses;
import com.componentlibrary.dto.response.PageResponse;
import com.componentlibrary.security.AuthUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** Platform overview, audit log and category management: ADMIN accounts only. */
@RestController
@RequestMapping("/api/v1/admin")
@PreAuthorize("hasRole('ADMIN')")
@Tag(name = "Administration")
public class AdminController {

    private static final CacheControl NO_STORE = CacheControl.noStore();

    private final AdminStatsService stats;
    private final AdminCategoryService categories;

    public AdminController(AdminStatsService stats, AdminCategoryService categories) {
        this.stats = stats;
        this.categories = categories;
    }

    @GetMapping("/statistics")
    @Operation(summary = "Users, submissions, published components, moderation queue and recent activity")
    public ResponseEntity<AccountResponses.AdminStatistics> statistics() {
        return ResponseEntity.ok().cacheControl(NO_STORE).body(stats.statistics());
    }

    @GetMapping("/audit-logs")
    @Operation(summary = "Searchable, paginated audit log (never contains secrets)")
    public ResponseEntity<PageResponse<AccountResponses.AuditEntry>> auditLogs(
            @RequestParam(required = false) String action,
            @RequestParam(required = false) String entityType,
            @RequestParam(required = false) Long actorId,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        return ResponseEntity.ok().cacheControl(NO_STORE).body(stats.auditLog(action, entityType, actorId, search, page, size));
    }

    @GetMapping("/categories")
    @Operation(summary = "All categories, including disabled ones, with usage counts")
    public ResponseEntity<List<AccountResponses.AdminCategory>> categories() {
        return ResponseEntity.ok().cacheControl(NO_STORE).body(categories.list());
    }

    @PostMapping(value = "/categories", consumes = MediaType.APPLICATION_JSON_VALUE)
    @Operation(summary = "Create a category (the slug is generated from the name and never changes)")
    public ResponseEntity<AccountResponses.AdminCategory> createCategory(@AuthenticationPrincipal AuthUser admin,
                                                                         @RequestBody AccountRequests.CategoryWrite body) {
        return ResponseEntity.status(HttpStatus.CREATED).cacheControl(NO_STORE).body(categories.create(admin, body));
    }

    @PutMapping(value = "/categories/{id}", consumes = MediaType.APPLICATION_JSON_VALUE)
    @Operation(summary = "Edit a category's name, description or enabled flag")
    public ResponseEntity<AccountResponses.AdminCategory> updateCategory(@AuthenticationPrincipal AuthUser admin,
                                                                         @PathVariable Long id,
                                                                         @RequestBody AccountRequests.CategoryWrite body) {
        return ResponseEntity.ok().cacheControl(NO_STORE).body(categories.update(admin, id, body));
    }

    @DeleteMapping("/categories/{id}")
    @Operation(summary = "Delete an unused category (409 while components or submissions reference it)")
    public ResponseEntity<Void> deleteCategory(@AuthenticationPrincipal AuthUser admin, @PathVariable Long id) {
        categories.delete(admin, id);
        return ResponseEntity.noContent().cacheControl(NO_STORE).build();
    }
}
