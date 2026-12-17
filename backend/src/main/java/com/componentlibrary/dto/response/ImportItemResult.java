package com.componentlibrary.dto.response;

import java.util.List;

/** status: IMPORTED | WOULD_IMPORT (dry run) | SKIPPED_DUPLICATE | INVALID */
public record ImportItemResult(int index, String slug, String status, List<String> messages) {
}
