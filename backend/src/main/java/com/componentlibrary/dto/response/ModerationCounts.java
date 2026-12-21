package com.componentlibrary.dto.response;

import java.util.Map;

public record ModerationCounts(Map<String, Long> byStatus, long total) {
}
