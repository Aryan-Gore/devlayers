package com.componentlibrary.dto.response;

import java.time.Instant;

/** A single version including the code exactly as it was published. */
public record VersionDetailResponse(String version, String description, Instant createdAt, boolean current,
                                    CodeResponse code) {
}
