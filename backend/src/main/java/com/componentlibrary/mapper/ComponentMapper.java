package com.componentlibrary.mapper;

import com.componentlibrary.dto.response.CodeResponse;
import com.componentlibrary.dto.response.ComponentResponse;
import com.componentlibrary.entity.CodeBundle;
import com.componentlibrary.entity.Component;
import com.componentlibrary.entity.ComponentCode;
import com.componentlibrary.entity.ComponentFramework;
import com.componentlibrary.entity.ComponentTag;
import com.componentlibrary.validation.CatalogRules;

import java.time.ZoneOffset;
import java.util.List;

/** Explicit entity-to-DTO mapping. JPA entities are never serialized directly. */
@org.springframework.stereotype.Component
public class ComponentMapper {

    /** How much code a response carries. */
    public enum CodeLevel {
        /** No code at all (lean list). */
        NONE,
        /** html, css and javascript but no React source (what cards need for thumbnails). */
        PREVIEW,
        /** Everything, including the React source (details page). */
        FULL
    }

    public ComponentResponse toResponse(Component component, CodeLevel level) {
        return new ComponentResponse(
                component.getExternalId(),
                component.getSlug(),
                component.getName(),
                component.getDescription(),
                component.getCategory().getName(),
                frameworks(component),
                tags(component),
                component.getAuthorName(),
                component.getLicense(),
                component.getPreviewType(),
                component.getCurrentVersion(),
                component.isFeatured(),
                component.getPopularity(),
                component.getCreatedAt().atZone(ZoneOffset.UTC).toLocalDate().toString(),
                component.getUpdatedAt() == null ? null : component.getUpdatedAt().toString(),
                code(component, level));
    }

    private static List<String> tags(Component component) {
        return component.getTags().stream().map(ComponentTag::getTag).toList();
    }

    /** Frameworks always come back in the canonical order HTML, CSS, JavaScript, React. */
    private static List<String> frameworks(Component component) {
        List<String> present = component.getFrameworks().stream().map(ComponentFramework::getFramework).toList();
        return CatalogRules.FRAMEWORKS.stream().filter(present::contains).toList();
    }

    private static CodeResponse code(Component component, CodeLevel level) {
        if (level == CodeLevel.NONE) {
            return null;
        }
        String html = "";
        String css = "";
        String javascript = "";
        String react = "";
        for (ComponentCode code : component.getCodes()) {
            if (CodeBundle.VANILLA.equals(code.getFramework())) {
                html = nullToEmpty(code.getHtmlCode());
                css = nullToEmpty(code.getCssCode());
                javascript = nullToEmpty(code.getJavascriptCode());
            } else if (CodeBundle.REACT.equals(code.getFramework())) {
                react = nullToEmpty(code.getSourceCode());
            }
        }
        return new CodeResponse(html, css, javascript, level == CodeLevel.FULL ? react : null);
    }

    private static String nullToEmpty(String value) {
        return value == null ? "" : value;
    }
}
