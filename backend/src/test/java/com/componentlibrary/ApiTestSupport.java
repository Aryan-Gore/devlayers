package com.componentlibrary;

import com.componentlibrary.dto.request.ImportRequest;
import com.componentlibrary.importer.ImportMode;
import com.componentlibrary.importer.ImportService;
import com.componentlibrary.repository.ComponentRepository;
import com.componentlibrary.repository.ComponentSubmissionRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.cache.CacheManager;
import org.springframework.core.io.ClassPathResource;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.io.InputStream;

/** Boots the app on H2 (MySQL mode) with the 6-component fixture loaded through the real import service. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
public abstract class ApiTestSupport {

    protected static final String API = "/api/v1";

    @Autowired protected MockMvc mvc;
    @Autowired protected ObjectMapper json;
    @Autowired protected ComponentRepository components;
    @Autowired protected ComponentSubmissionRepository submissionRepository;
    @Autowired protected ImportService importService;
    @Autowired protected CacheManager cacheManager;

    @BeforeEach
    void resetCatalog() throws Exception {
        submissionRepository.deleteAll();
        components.deleteAll();
        cacheManager.getCacheNames().forEach(name -> cacheManager.getCache(name).clear());
        try (InputStream in = new ClassPathResource("fixture-components.json").getInputStream()) {
            ImportRequest request = json.readValue(in, ImportRequest.class);
            importService.importComponents(request, ImportMode.STRICT, false);
        }
    }
}
