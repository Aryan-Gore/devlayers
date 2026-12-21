package com.componentlibrary.submission;

import com.componentlibrary.dto.response.CodeResponse;
import com.componentlibrary.dto.response.VersionDetailResponse;
import com.componentlibrary.dto.response.VersionSummary;
import com.componentlibrary.entity.CodeBundle;
import com.componentlibrary.entity.Component;
import com.componentlibrary.entity.ComponentCode;
import com.componentlibrary.entity.ComponentStatus;
import com.componentlibrary.entity.ComponentVersion;
import com.componentlibrary.entity.SemVer;
import com.componentlibrary.exception.InvalidRequestException;
import com.componentlibrary.exception.ResourceNotFoundException;
import com.componentlibrary.repository.ComponentRepository;
import com.componentlibrary.repository.ComponentVersionRepository;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * Version history. A version is immutable: this class only ever INSERTS version rows, so an update can never
 * overwrite or silently replace an earlier version (the unique key on (component, version) also forbids it).
 */
@Service
public class VersionService {

    public static final String INITIAL_DESCRIPTION = "Initial release";

    private final ComponentVersionRepository versions;
    private final ComponentRepository components;

    public VersionService(ComponentVersionRepository versions, ComponentRepository components) {
        this.versions = versions;
        this.components = components;
    }

    /** Version 1.0.0 for a new component. Joins the caller's transaction. */
    @Transactional(propagation = Propagation.MANDATORY)
    public String recordInitial(Component component, String description, Long submissionId) {
        String text = description == null || description.isBlank() ? INITIAL_DESCRIPTION : description;
        save(component, SemVer.INITIAL, text, submissionId);
        component.setCurrentVersion(SemVer.INITIAL.toString());
        return SemVer.INITIAL.toString();
    }

    /**
     * Makes sure the component's CURRENT code is preserved as a version before it is replaced
     * (components created before versioning existed get 1.0.0 from the migration; this is the safety net).
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void ensureBaseline(Component component) {
        if (!versions.existsByComponent_Id(component.getId())) {
            save(component, SemVer.INITIAL, INITIAL_DESCRIPTION, null);
            component.setCurrentVersion(SemVer.INITIAL.toString());
        }
    }

    /** Stores the component's CURRENT code as the next version and moves currentVersion to it. */
    @Transactional(propagation = Propagation.MANDATORY)
    public String recordUpdate(Component component, String bump, String description, Long submissionId) {
        List<String> existing = versions.findVersionNumbersNewestFirst(component.getId());
        SemVer latest = existing.isEmpty() ? SemVer.INITIAL : SemVer.parse(existing.get(0));
        SemVer next = latest.bump(bump == null ? "minor" : bump);
        save(component, next, description, submissionId);
        component.setCurrentVersion(next.toString());
        return next.toString();
    }

    private void save(Component component, SemVer version, String description, Long submissionId) {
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
        versions.save(new ComponentVersion(component, version, description,
                CodeHasher.hash(html, css, javascript, react), html, css, javascript, react, submissionId));
    }

    @Cacheable(cacheNames = "componentVersions", key = "'list-' + #slug")
    @Transactional(readOnly = true)
    public List<VersionSummary> list(String slug) {
        Component component = published(slug);
        String current = component.getCurrentVersion();
        return versions.findSummaries(component.getId()).stream()
                .map(summary -> summary.asCurrent(summary.version().equals(current)))
                .toList();
    }

    @Cacheable(cacheNames = "componentVersions", key = "'v-' + #slug + '-' + #version")
    @Transactional(readOnly = true)
    public VersionDetailResponse get(String slug, String version) {
        if (!SemVer.isValid(version)) {
            throw new InvalidRequestException("version must look like 1.2.3");
        }
        Component component = published(slug);
        ComponentVersion found = versions.findByComponent_IdAndVersionNumber(component.getId(), version)
                .orElseThrow(() -> new ResourceNotFoundException("Version not found"));
        return new VersionDetailResponse(found.getVersionNumber(), found.getVersionDescription(), found.getCreatedAt(),
                found.getVersionNumber().equals(component.getCurrentVersion()),
                new CodeResponse(nullToEmpty(found.getHtmlCode()), nullToEmpty(found.getCssCode()),
                        nullToEmpty(found.getJavascriptCode()), nullToEmpty(found.getReactCode())));
    }

    private Component published(String slug) {
        return components.findBySlugAndStatus(slug, ComponentStatus.PUBLISHED)
                .orElseThrow(() -> new ResourceNotFoundException("Component not found"));
    }

    private static String nullToEmpty(String value) {
        return value == null ? "" : value;
    }
}
