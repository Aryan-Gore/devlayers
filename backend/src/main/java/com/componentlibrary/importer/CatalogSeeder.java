package com.componentlibrary.importer;

import com.componentlibrary.dto.request.ImportRequest;
import com.componentlibrary.dto.response.ImportReport;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.annotation.Order;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Component;

import java.io.InputStream;

/**
 * Loads the bundled catalog (resources/seed/catalog.json, generated from src/catalog by
 * scripts/export-catalog.mjs) when app.seed.enabled=true. It uses skip-duplicates mode, so it is safe to
 * run on every start: existing components are left alone and only missing ones are added.
 */
@Component
@Order(1)
@ConditionalOnProperty(name = "app.seed.enabled", havingValue = "true")
public class CatalogSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(CatalogSeeder.class);

    private final ImportService importService;
    private final ObjectMapper objectMapper;
    private final Resource seedFile;

    public CatalogSeeder(ImportService importService, ObjectMapper objectMapper,
                         @Value("${app.seed.file:classpath:seed/catalog.json}") Resource seedFile) {
        this.importService = importService;
        this.objectMapper = objectMapper;
        this.seedFile = seedFile;
    }

    @Override
    public void run(ApplicationArguments args) throws Exception {
        if (!seedFile.exists()) {
            log.warn("Seed file {} not found; skipping seeding", seedFile);
            return;
        }
        try (InputStream in = seedFile.getInputStream()) {
            ImportRequest request = objectMapper.readValue(in, ImportRequest.class);
            ImportReport report = importService.importComponents(request, ImportMode.SKIP_DUPLICATES, false);
            log.info("Catalog seed: {} imported, {} already present, {} invalid (of {})",
                    report.imported(), report.skipped(), report.invalid(), report.total());
            report.items().stream().filter(item -> item.status().equals("INVALID"))
                    .forEach(item -> log.warn("Seed entry {} invalid: {}", item.slug(), item.messages()));
        }
    }
}
