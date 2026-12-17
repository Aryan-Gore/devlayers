package com.componentlibrary.dto.response;

import java.time.Instant;

public record HealthResponse(String status, String database, String version, Instant timestamp) {
}
