package com.componentlibrary.controller;

import com.componentlibrary.dto.response.CategoryResponse;
import com.componentlibrary.dto.response.StatsResponse;
import com.componentlibrary.service.CategoryService;
import com.componentlibrary.service.ComponentService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Duration;
import java.util.List;

@RestController
@RequestMapping("/api/v1")
@Tag(name = "Categories")
public class CategoryController {

    private static final CacheControl PUBLIC_CACHE = CacheControl.maxAge(Duration.ofSeconds(60)).cachePublic();

    private final CategoryService categoryService;
    private final ComponentService componentService;

    public CategoryController(CategoryService categoryService, ComponentService componentService) {
        this.categoryService = categoryService;
        this.componentService = componentService;
    }

    @GetMapping("/categories")
    @Operation(summary = "All categories with component counts")
    public ResponseEntity<List<CategoryResponse>> list() {
        return ResponseEntity.ok().cacheControl(PUBLIC_CACHE).body(categoryService.list());
    }

    @GetMapping("/categories/{slug}")
    @Operation(summary = "One category by slug")
    public ResponseEntity<CategoryResponse> bySlug(@PathVariable String slug) {
        return ResponseEntity.ok().cacheControl(PUBLIC_CACHE).body(categoryService.getBySlug(slug));
    }

    @GetMapping("/stats")
    @Operation(summary = "Catalog totals")
    public ResponseEntity<StatsResponse> stats() {
        return ResponseEntity.ok().cacheControl(PUBLIC_CACHE).body(componentService.stats());
    }
}
