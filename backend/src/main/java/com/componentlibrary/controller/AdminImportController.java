package com.componentlibrary.controller;

import com.componentlibrary.dto.request.ImportRequest;
import com.componentlibrary.dto.response.ImportReport;
import com.componentlibrary.importer.ImportMode;
import com.componentlibrary.importer.ImportService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;


/**
 * Administrative import. Access (shared secret, size limit, hidden-when-disabled) is enforced by
 * AdminAccessInterceptor before the body is read.
 */
@RestController
@RequestMapping("/api/v1/admin")
@Tag(name = "Admin import")
public class AdminImportController {

    private final ImportService importService;

    public AdminImportController(ImportService importService) {
        this.importService = importService;
    }

    @PostMapping(value = "/components/import", consumes = MediaType.APPLICATION_JSON_VALUE)
    @Operation(summary = "Import components from the Studio JSON export (admin token required)")
    public ResponseEntity<ImportReport> importComponents(
            @RequestParam(defaultValue = "skip-duplicates") String mode,
            @RequestParam(defaultValue = "false") boolean dryRun,
            @RequestBody ImportRequest body) {
        ImportMode importMode = ImportMode.fromValue(mode);
        ImportReport report = importService.importComponents(body, importMode, dryRun);
        boolean strictRejected = importMode == ImportMode.STRICT && (report.skipped() > 0 || report.invalid() > 0);
        return ResponseEntity.status(strictRejected ? HttpStatus.CONFLICT : HttpStatus.OK)
                .cacheControl(CacheControl.noStore())
                .body(report);
    }
}
