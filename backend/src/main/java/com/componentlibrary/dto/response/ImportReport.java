package com.componentlibrary.dto.response;

import java.util.List;

public record ImportReport(String mode, boolean dryRun, int total, int imported, int skipped, int invalid,
                           List<ImportItemResult> items) {
}
