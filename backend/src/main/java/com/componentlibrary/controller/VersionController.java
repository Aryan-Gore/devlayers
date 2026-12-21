package com.componentlibrary.controller;

import com.componentlibrary.dto.response.VersionDetailResponse;
import com.componentlibrary.dto.response.VersionSummary;
import com.componentlibrary.submission.VersionService;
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

/** Public, read-only version history of published components. */
@RestController
@RequestMapping("/api/v1/components/{slug}/versions")
@Tag(name = "Versions")
public class VersionController {

    private static final CacheControl PUBLIC_CACHE = CacheControl.maxAge(Duration.ofSeconds(60)).cachePublic();

    private final VersionService versions;

    public VersionController(VersionService versions) {
        this.versions = versions;
    }

    @GetMapping
    @Operation(summary = "Version history, newest first")
    public ResponseEntity<List<VersionSummary>> list(@PathVariable String slug) {
        return ResponseEntity.ok().cacheControl(PUBLIC_CACHE).body(versions.list(slug));
    }

    @GetMapping("/{version}")
    @Operation(summary = "One version with the code exactly as published")
    public ResponseEntity<VersionDetailResponse> get(@PathVariable String slug, @PathVariable String version) {
        return ResponseEntity.ok().cacheControl(PUBLIC_CACHE).body(versions.get(slug, version));
    }
}
