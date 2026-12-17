package com.componentlibrary.mapper;

import com.componentlibrary.dto.response.ComponentResponse;
import com.componentlibrary.entity.Category;
import com.componentlibrary.entity.CodeBundle;
import com.componentlibrary.entity.Component;
import com.componentlibrary.mapper.ComponentMapper.CodeLevel;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;

class ComponentMapperTest {

    private final ComponentMapper mapper = new ComponentMapper();

    private Component sample() {
        Category category = new Category();
        category.setName("Cards");
        category.setSlug("cards");
        Component component = new Component();
        component.setExternalId("cmp-009");
        component.setSlug("glass-card");
        component.setName("Glass Card");
        component.setDescription("A card with a blurred glass backdrop.");
        component.setCategory(category);
        component.setAuthorName("DevLayers");
        component.setLicense("MIT");
        component.setPreviewType("card");
        component.setPopularity(12);
        component.setCreatedAt(Instant.parse("2026-03-10T00:00:00Z"));
        // added out of canonical order on purpose
        component.addFramework("React");
        component.addFramework("HTML");
        component.addFramework("CSS");
        component.addTag("glass");
        component.addTag("modern");
        var vanilla = component.addCode(CodeBundle.VANILLA);
        vanilla.setHtmlCode("<div></div>");
        vanilla.setCssCode("div{}");
        component.addCode(CodeBundle.REACT).setSourceCode("export default () => null;");
        return component;
    }

    @Test
    void mapsMetadataToTheFrontendContract() {
        ComponentResponse response = mapper.toResponse(sample(), CodeLevel.NONE);
        assertEquals("cmp-009", response.id());
        assertEquals("Cards", response.category());
        assertEquals(List.of("HTML", "CSS", "React"), response.frameworks());
        assertEquals(List.of("glass", "modern"), response.tags());
        assertEquals("2026-03-10", response.createdAt());
        assertNull(response.code());
    }

    @Test
    void previewLevelOmitsTheReactSource() {
        ComponentResponse response = mapper.toResponse(sample(), CodeLevel.PREVIEW);
        assertEquals("<div></div>", response.code().html());
        assertEquals("", response.code().javascript());
        assertNull(response.code().react());
    }

    @Test
    void fullLevelIncludesEverything() {
        ComponentResponse response = mapper.toResponse(sample(), CodeLevel.FULL);
        assertNotNull(response.code().react());
        assertEquals("export default () => null;", response.code().react());
    }
}
