package com.componentlibrary.importer;

import com.componentlibrary.dto.request.ImportCode;
import com.componentlibrary.dto.request.ImportItem;
import com.componentlibrary.dto.request.ImportRequest;
import com.componentlibrary.dto.response.ImportReport;
import com.componentlibrary.entity.Category;
import com.componentlibrary.exception.InvalidRequestException;
import com.componentlibrary.repository.CategoryRepository;
import com.componentlibrary.repository.ComponentRepository;
import jakarta.validation.Validation;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.cache.CacheManager;
import org.springframework.cache.concurrent.ConcurrentMapCacheManager;
import org.springframework.transaction.PlatformTransactionManager;

import java.util.Collection;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ImportServiceTest {

    private ComponentRepository components;
    private ImportService service;
    private ConcurrentMapCacheManager cacheManager;

    @BeforeEach
    void setUp() {
        components = mock(ComponentRepository.class);
        CategoryRepository categories = mock(CategoryRepository.class);
        Category cards = new Category();
        cards.setName("Cards");
        cards.setSlug("cards");
        when(categories.findAll()).thenReturn(List.of(cards));
        cacheManager = new ConcurrentMapCacheManager("componentDetail");
        cacheManager.getCache("componentDetail").put("old", "value");
        ImportValidator validator = new ImportValidator(Validation.buildDefaultValidatorFactory().getValidator());
        service = new ImportService(components, categories, validator, mock(com.componentlibrary.submission.VersionService.class), (CacheManager) cacheManager,
                mock(PlatformTransactionManager.class), 100);
    }

    private ImportItem item(String slug) {
        return new ImportItem(null, "Item " + slug, slug, "A description that is long enough to pass.", "Cards",
                List.of("HTML"), List.of("x"), null, "MIT", "card", null, null, null, null,
                new ImportCode("<p></p>", "", "", ""));
    }

    private ImportRequest request(ImportItem... items) {
        return new ImportRequest("devlayers-components", 1, List.of(items));
    }

    @Test
    void savesEveryNewValidEntryAndClearsCaches() {
        ImportReport report = service.importComponents(request(item("one-card"), item("two-card")), ImportMode.SKIP_DUPLICATES, false);
        assertEquals(2, report.imported());
        verify(components, times(2)).save(any());
        assertEquals(null, cacheManager.getCache("componentDetail").get("old"));
    }

    @Test
    void skipsSlugsThatAlreadyExist() {
        when(components.findExistingSlugs(any(Collection.class))).thenReturn(List.of("one-card"));
        ImportReport report = service.importComponents(request(item("one-card"), item("two-card")), ImportMode.SKIP_DUPLICATES, false);
        assertEquals(1, report.imported());
        assertEquals(1, report.skipped());
        assertEquals("SKIPPED_DUPLICATE", report.items().get(0).status());
        verify(components, times(1)).save(any());
    }

    @Test
    void strictModeWritesNothingWhenAnythingIsWrong() {
        when(components.findExistingSlugs(any(Collection.class))).thenReturn(List.of("one-card"));
        ImportReport report = service.importComponents(request(item("one-card"), item("two-card")), ImportMode.STRICT, false);
        assertEquals(0, report.imported());
        assertEquals("NOT_IMPORTED", report.items().get(1).status());
        verify(components, never()).save(any());
    }

    @Test
    void dryRunNeverSaves() {
        ImportReport report = service.importComponents(request(item("one-card")), ImportMode.SKIP_DUPLICATES, true);
        assertEquals("WOULD_IMPORT", report.items().get(0).status());
        verify(components, never()).save(any());
    }

    @Test
    void invalidEntriesAreReportedAndOthersStillImport() {
        ImportItem bad = new ImportItem(null, "", "bad", "short", "Cards", List.of("HTML"), List.of(), null, "MIT", "card",
                null, null, null, null, new ImportCode("<p></p>", "", "", ""));
        ImportReport report = service.importComponents(request(bad, item("good-card")), ImportMode.SKIP_DUPLICATES, false);
        assertEquals(1, report.invalid());
        assertEquals(1, report.imported());
    }

    @Test
    void rejectsEmptyAndOversizedRequests() {
        assertThrows(InvalidRequestException.class,
                () -> service.importComponents(new ImportRequest(null, null, List.of()), ImportMode.STRICT, false));
        ImportItem[] many = new ImportItem[101];
        for (int i = 0; i < many.length; i++) {
            many[i] = item("card-" + i);
        }
        assertThrows(InvalidRequestException.class,
                () -> service.importComponents(request(many), ImportMode.SKIP_DUPLICATES, false));
    }
}
