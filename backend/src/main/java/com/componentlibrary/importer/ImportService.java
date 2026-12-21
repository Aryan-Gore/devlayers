package com.componentlibrary.importer;

import com.componentlibrary.dto.request.ImportItem;
import com.componentlibrary.dto.request.ImportRequest;
import com.componentlibrary.dto.response.ImportItemResult;
import com.componentlibrary.dto.response.ImportReport;
import com.componentlibrary.entity.Category;
import com.componentlibrary.entity.CodeBundle;
import com.componentlibrary.entity.Component;
import com.componentlibrary.entity.ComponentCode;
import com.componentlibrary.exception.DuplicateResourceException;
import com.componentlibrary.exception.InvalidRequestException;
import com.componentlibrary.repository.CategoryRepository;
import com.componentlibrary.repository.ComponentRepository;
import com.componentlibrary.submission.VersionService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.cache.CacheManager;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * The controlled write path. Components only enter the database through here (admin endpoint,
 * CLI import or startup seed). Existing components are NEVER overwritten: a duplicate slug or id is
 * reported and skipped (or rejects the whole import in strict mode).
 */
@Service
public class ImportService {

    private static final Logger log = LoggerFactory.getLogger(ImportService.class);

    private final ComponentRepository components;
    private final CategoryRepository categories;
    private final ImportValidator validator;
    private final VersionService versions;
    private final CacheManager cacheManager;
    private final TransactionTemplate transaction;
    private final int maxItems;

    public ImportService(ComponentRepository components, CategoryRepository categories, ImportValidator validator,
                         VersionService versions, CacheManager cacheManager, PlatformTransactionManager transactionManager,
                         @Value("${app.admin.max-import-items:100}") int maxItems) {
        this.components = components;
        this.categories = categories;
        this.validator = validator;
        this.versions = versions;
        this.cacheManager = cacheManager;
        this.transaction = new TransactionTemplate(transactionManager);
        this.maxItems = maxItems;
    }

    public ImportReport importComponents(ImportRequest request, ImportMode mode, boolean dryRun) {
        List<ImportItem> items = checkEnvelope(request);

        Map<String, Category> categoryByName = new HashMap<>();
        for (Category category : categories.findAll()) {
            categoryByName.put(category.getName().toLowerCase(Locale.ROOT), category);
        }

        // 1. validate every entry
        int count = items.size();
        List<ImportValidator.Result> validated = new ArrayList<>(count);
        for (ImportItem item : items) {
            validated.add(validator.validate(item, categoryByName));
        }

        // 2. duplicates inside the file and in the database
        Set<String> slugs = new HashSet<>();
        Set<String> ids = new HashSet<>();
        for (ImportValidator.Result result : validated) {
            if (result.valid()) {
                slugs.add(result.value().slug());
                if (result.value().externalId() != null) {
                    ids.add(result.value().externalId());
                }
            }
        }
        Set<String> existingSlugs = slugs.isEmpty() ? Set.of() : new HashSet<>(components.findExistingSlugs(slugs));
        Set<String> existingIds = new HashSet<>();
        if (!ids.isEmpty()) {
            // MySQL compares ids case-insensitively, so compare in lower case here too.
            components.findExistingExternalIds(ids).forEach(id -> existingIds.add(id.toLowerCase(Locale.ROOT)));
        }

        List<ImportItemResult> results = new ArrayList<>(count);
        List<NormalizedComponent> toInsert = new ArrayList<>();
        Set<String> seenSlugs = new HashSet<>();
        Set<String> seenIds = new HashSet<>();
        int imported = 0;
        int skipped = 0;
        int invalid = 0;

        for (int i = 0; i < count; i++) {
            ImportValidator.Result result = validated.get(i);
            String slugLabel = items.get(i) == null ? null : items.get(i).slug();
            if (!result.valid()) {
                invalid++;
                results.add(new ImportItemResult(i, slugLabel, "INVALID", result.errors()));
                continue;
            }
            NormalizedComponent value = result.value();
            List<String> clashes = new ArrayList<>();
            if (existingSlugs.contains(value.slug())) {
                clashes.add("slug '" + value.slug() + "' already exists");
            }
            if (value.externalId() != null && existingIds.contains(value.externalId().toLowerCase(Locale.ROOT))) {
                clashes.add("id '" + value.externalId() + "' already exists");
            }
            if (!seenSlugs.add(value.slug())) {
                clashes.add("slug '" + value.slug() + "' appears more than once in this file");
            }
            if (value.externalId() != null && !seenIds.add(value.externalId().toLowerCase(Locale.ROOT))) {
                clashes.add("id '" + value.externalId() + "' appears more than once in this file");
            }
            if (!clashes.isEmpty()) {
                skipped++;
                results.add(new ImportItemResult(i, value.slug(), "SKIPPED_DUPLICATE", clashes));
                continue;
            }
            toInsert.add(value);
            imported++;
            results.add(new ImportItemResult(i, value.slug(), dryRun ? "WOULD_IMPORT" : "IMPORTED", List.of()));
        }

        boolean rejected = mode == ImportMode.STRICT && (skipped > 0 || invalid > 0);
        if (rejected) {
            // strict mode writes nothing when anything is wrong
            List<ImportItemResult> reported = new ArrayList<>();
            for (ImportItemResult item : results) {
                boolean ok = item.status().equals("IMPORTED") || item.status().equals("WOULD_IMPORT");
                reported.add(ok ? new ImportItemResult(item.index(), item.slug(), "NOT_IMPORTED",
                        List.of("not written because strict mode rejects the whole file")) : item);
            }
            return new ImportReport(mode.value(), dryRun, count, 0, skipped, invalid, reported);
        }

        if (!dryRun && !toInsert.isEmpty()) {
            persist(toInsert);
            clearCaches();
            log.info("Imported {} component(s), skipped {}, invalid {}", imported, skipped, invalid);
        }
        return new ImportReport(mode.value(), dryRun, count, imported, skipped, invalid, results);
    }

    private List<ImportItem> checkEnvelope(ImportRequest request) {
        if (request == null || request.components() == null || request.components().isEmpty()) {
            throw new InvalidRequestException("components must contain at least one entry");
        }
        if (request.format() != null && !"devlayers-components".equals(request.format())) {
            throw new InvalidRequestException("Unsupported format '" + request.format() + "'");
        }
        if (request.version() != null && request.version() != 1) {
            throw new InvalidRequestException("Unsupported version " + request.version());
        }
        if (request.components().size() > maxItems) {
            throw new InvalidRequestException("At most " + maxItems + " components can be imported at once");
        }
        return request.components();
    }

    /** One transaction: either every new component is stored or none is. */
    private void persist(List<NormalizedComponent> toInsert) {
        try {
            transaction.executeWithoutResult(status -> {
                for (NormalizedComponent value : toInsert) {
                    Component entity = toEntity(value);
                    components.save(entity);
                    versions.recordInitial(entity, null, null); // every public component starts at version 1.0.0
                }
            });
        } catch (DataIntegrityViolationException ex) {
            // Lost a race with another writer: surface it as a conflict, never overwrite.
            log.warn("Import rejected by a database constraint", ex);
            throw new DuplicateResourceException("A component with the same slug or id already exists");
        }
    }

    private static Component toEntity(NormalizedComponent value) {
        Component component = new Component();
        component.setExternalId(value.externalId() != null ? value.externalId() : generateId());
        component.setSlug(value.slug());
        component.setName(value.name());
        component.setDescription(value.description());
        component.setCategory(value.category());
        component.setAuthorName(value.author());
        component.setLicense(value.license());
        component.setPreviewType(value.previewType());
        component.setFeatured(value.featured());
        component.setPopularity(value.popularity());
        component.setStatus(value.status());
        component.setCreatedAt(value.createdAt());
        value.frameworks().forEach(component::addFramework);
        value.tags().forEach(component::addTag);

        ComponentCode vanilla = component.addCode(CodeBundle.VANILLA);
        vanilla.setHtmlCode(value.html());
        vanilla.setCssCode(value.css());
        vanilla.setJavascriptCode(value.javascript());
        if (!value.react().isEmpty()) {
            component.addCode(CodeBundle.REACT).setSourceCode(value.react());
        }
        return component;
    }

    static String generateId() {
        return "imp-" + UUID.randomUUID().toString().replace("-", "").substring(0, 12);
    }

    private void clearCaches() {
        for (String name : cacheManager.getCacheNames()) {
            var cache = cacheManager.getCache(name);
            if (cache != null) {
                cache.clear();
            }
        }
    }
}
