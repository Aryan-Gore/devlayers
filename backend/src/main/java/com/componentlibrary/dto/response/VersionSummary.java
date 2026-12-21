package com.componentlibrary.dto.response;

import java.time.Instant;

/** One entry of a component's version history. `current` marks the version the public component shows. */
public record VersionSummary(String version, String description, Instant createdAt, boolean current) {
    public VersionSummary asCurrent(boolean value) {
        return new VersionSummary(version, description, createdAt, value);
    }
}
