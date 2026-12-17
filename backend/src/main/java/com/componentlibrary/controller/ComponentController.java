package com.componentlibrary.controller;

import com.componentlibrary.dto.response.ComponentResponse;
import com.componentlibrary.dto.response.FacetsResponse;
import com.componentlibrary.dto.response.PageResponse;
import com.componentlibrary.dto.response.CategoryResponse;
import com.componentlibrary.dto.response.StatsResponse;
import com.componentlibrary.service.CategoryService;
import com.componentlibrary.service.ComponentQueryFactory;
import com.componentlibrary.service.ComponentService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;
import java.util.List;

/** Public, read-only catalog endpoints. Controllers only translate HTTP; the logic lives in the services. */
@RestController
@RequestMapping("/api/v1/components")
@Tag(name = "Components")
public class ComponentController {

    private static final CacheControl PUBLIC_CACHE = CacheControl.maxAge(Duration.ofSeconds(60)).cachePublic();

    private final ComponentService componentService;
    private final CategoryService categoryService;
    private final ComponentQueryFactory queryFactory;

    public ComponentController(ComponentService componentService, CategoryService categoryService,
                               ComponentQueryFactory queryFactory) {
        this.componentService = componentService;
        this.categoryService = categoryService;
        this.queryFactory = queryFactory;
    }

    @GetMapping
    @Operation(summary = "Search, filter, sort and paginate components (database-level)")
    public ResponseEntity<PageResponse<ComponentResponse>> list(
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) List<String> framework,
            @RequestParam(required = false) List<String> tags,
            @RequestParam(required = false) String sort,
            @RequestParam(required = false) String direction,
            @RequestParam(required = false) Boolean featured,
            @RequestParam(required = false) List<String> ids,
            @RequestParam(defaultValue = "false") boolean includeCode) {
        var query = queryFactory.build(page, size, search, category, framework, tags, sort, direction, featured, ids,
                includeCode);
        return ResponseEntity.ok().cacheControl(PUBLIC_CACHE).body(componentService.search(query));
    }

    @GetMapping("/featured")
    @Operation(summary = "Featured components, most popular first")
    public ResponseEntity<List<ComponentResponse>> featured(@RequestParam(defaultValue = "6") int limit) {
        return ResponseEntity.ok().cacheControl(PUBLIC_CACHE).body(componentService.featured(limit));
    }

    @GetMapping("/popular")
    @Operation(summary = "Most popular components")
    public ResponseEntity<List<ComponentResponse>> popular(@RequestParam(defaultValue = "6") int limit) {
        return ResponseEntity.ok().cacheControl(PUBLIC_CACHE).body(componentService.popular(limit));
    }

    @GetMapping("/recent")
    @Operation(summary = "Most recently added components")
    public ResponseEntity<List<ComponentResponse>> recent(@RequestParam(defaultValue = "6") int limit) {
        return ResponseEntity.ok().cacheControl(PUBLIC_CACHE).body(componentService.recent(limit));
    }

    @GetMapping("/categories")
    @Operation(summary = "Categories with component counts (same data as /categories)")
    public ResponseEntity<List<CategoryResponse>> categories() {
        return ResponseEntity.ok().cacheControl(PUBLIC_CACHE).body(categoryService.list());
    }

    @GetMapping("/facets")
    @Operation(summary = "Filter options with counts for the Explore page")
    public ResponseEntity<FacetsResponse> facets(@RequestParam(defaultValue = "16") int maxTags) {
        return ResponseEntity.ok().cacheControl(PUBLIC_CACHE).body(componentService.facets(maxTags));
    }

    @GetMapping("/{slug}")
    @Operation(summary = "One component with all of its code, by slug")
    public ResponseEntity<ComponentResponse> bySlug(@PathVariable String slug) {
        return ResponseEntity.ok().cacheControl(PUBLIC_CACHE).body(componentService.getBySlug(slug));
    }

    @GetMapping("/{slug}/related")
    @Operation(summary = "Components related to this one")
    public ResponseEntity<List<ComponentResponse>> related(@PathVariable String slug,
                                                          @RequestParam(defaultValue = "4") int limit) {
        return ResponseEntity.ok().cacheControl(PUBLIC_CACHE).body(componentService.related(slug, limit));
    }
}
