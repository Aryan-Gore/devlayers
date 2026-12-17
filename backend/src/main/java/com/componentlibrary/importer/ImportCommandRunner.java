package com.componentlibrary.importer;

import com.componentlibrary.dto.request.ImportRequest;
import com.componentlibrary.dto.response.ImportReport;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

import java.nio.file.Files;
import java.nio.file.Path;

/**
 * Administrative CLI import. It only runs when APP_IMPORT_FILE / app.import.file is set, prints a report and
 * exits. It needs shell access to the host, so there is no network surface:
 *
 *   java -jar app.jar --spring.main.web-application-type=none --app.import.file=my-components.json
 *        [--app.import.mode=strict] [--app.import.dry-run=true]
 */
@Component
@Order(2)
@ConditionalOnExpression("'${app.import.file:}' != ''")
public class ImportCommandRunner implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(ImportCommandRunner.class);

    private final ImportService importService;
    private final ObjectMapper objectMapper;
    private final ConfigurableApplicationContext context;
    private final String file;
    private final String mode;
    private final boolean dryRun;

    public ImportCommandRunner(ImportService importService, ObjectMapper objectMapper,
                               ConfigurableApplicationContext context,
                               @Value("${app.import.file}") String file,
                               @Value("${app.import.mode:skip-duplicates}") String mode,
                               @Value("${app.import.dry-run:false}") boolean dryRun) {
        this.importService = importService;
        this.objectMapper = objectMapper;
        this.context = context;
        this.file = file;
        this.mode = mode;
        this.dryRun = dryRun;
    }

    @Override
    public void run(ApplicationArguments args) throws Exception {
        int exitCode = 0;
        try {
            ImportRequest request = objectMapper.readValue(Files.readString(Path.of(file)), ImportRequest.class);
            ImportReport report = importService.importComponents(request, ImportMode.fromValue(mode), dryRun);
            log.info("Import report:\n{}", objectMapper.writerWithDefaultPrettyPrinter().writeValueAsString(report));
            if (report.invalid() > 0 || (report.imported() == 0 && report.skipped() > 0 && !dryRun
                    && ImportMode.fromValue(mode) == ImportMode.STRICT)) {
                exitCode = 2;
            }
        } catch (Exception ex) {
            log.error("Import failed: {}", ex.getMessage());
            exitCode = 1;
        }
        int code = exitCode;
        System.exit(org.springframework.boot.SpringApplication.exit(context, () -> code));
    }
}
