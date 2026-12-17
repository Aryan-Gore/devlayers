package com.componentlibrary.controller;

import com.componentlibrary.dto.response.HealthResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;

@RestController
@RequestMapping("/api/v1/health")
@Tag(name = "Health")
public class HealthController {

    private static final Logger log = LoggerFactory.getLogger(HealthController.class);

    private final JdbcTemplate jdbc;
    private final String version;

    public HealthController(JdbcTemplate jdbc, @Value("${info.app.version:0.4.0}") String version) {
        this.jdbc = jdbc;
        this.version = version;
    }

    @GetMapping
    @Operation(summary = "Liveness plus a database round-trip")
    public ResponseEntity<HealthResponse> health() {
        boolean databaseUp;
        try {
            Integer one = jdbc.queryForObject("SELECT 1", Integer.class);
            databaseUp = one != null && one == 1;
        } catch (Exception ex) {
            log.warn("Health check: database unreachable", ex);
            databaseUp = false;
        }
        HealthResponse body = new HealthResponse(databaseUp ? "UP" : "DOWN", databaseUp ? "UP" : "DOWN", version, Instant.now());
        return ResponseEntity.status(databaseUp ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE)
                .cacheControl(CacheControl.noStore()).body(body);
    }
}
