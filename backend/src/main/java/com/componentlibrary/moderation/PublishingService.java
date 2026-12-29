package com.componentlibrary.moderation;

import com.componentlibrary.account.AuditLogService;
import com.componentlibrary.dto.response.PublishResult;
import com.componentlibrary.entity.Category;
import com.componentlibrary.entity.CodeBundle;
import com.componentlibrary.entity.Component;
import com.componentlibrary.entity.ComponentCode;
import com.componentlibrary.entity.ComponentStatus;
import com.componentlibrary.entity.ComponentSubmission;
import com.componentlibrary.entity.SubmissionHistory;
import com.componentlibrary.entity.SubmissionStatus;
import com.componentlibrary.exception.DuplicateResourceException;
import com.componentlibrary.exception.InvalidStateTransitionException;
import com.componentlibrary.exception.ResourceNotFoundException;
import com.componentlibrary.importer.NormalizedComponent;
import com.componentlibrary.repository.ComponentRepository;
import com.componentlibrary.repository.ComponentSubmissionRepository;
import com.componentlibrary.repository.SubmissionHistoryRepository;
import com.componentlibrary.submission.SubmissionIds;
import com.componentlibrary.submission.SubmissionMapper;
import com.componentlibrary.submission.SubmissionValidator;
import com.componentlibrary.submission.VersionService;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

/**
 * The only place a submission becomes a public component. One transaction: validate again, check the slug,
 * write the component (or its next version), the code, tags and frameworks, then mark the submission PUBLISHED
 * and record the history. Any exception rolls EVERYTHING back, so a half-published component can never exist and
 * the submission stays APPROVED for a retry.
 */
@Service
public class PublishingService {

    private final ComponentSubmissionRepository submissions;
    private final SubmissionHistoryRepository history;
    private final ComponentRepository components;
    private final SubmissionValidator validator;
    private final SubmissionMapper mapper;
    private final VersionService versions;
    private final AuditLogService auditLog;

    public PublishingService(ComponentSubmissionRepository submissions, SubmissionHistoryRepository history,
                             ComponentRepository components, SubmissionValidator validator, SubmissionMapper mapper,
                             VersionService versions, AuditLogService auditLog) {
        this.submissions = submissions;
        this.history = history;
        this.components = components;
        this.validator = validator;
        this.mapper = mapper;
        this.versions = versions;
        this.auditLog = auditLog;
    }

    /**
     * Any moderator or administrator may publish an APPROVED submission (the reviewer who approved it need not be
     * the one who publishes), except that a moderator cannot publish their own work.
     */
    @Transactional
    public PublishResult publish(String publicId, String note, Actor actor) {
        if (!SubmissionIds.isValid(publicId)) {
            throw new ResourceNotFoundException("Submission not found");
        }
        ComponentSubmission s = submissions.findByPublicIdForUpdate(publicId)
                .orElseThrow(() -> new ResourceNotFoundException("Submission not found"));
        ReviewRules.forbidSelfReview(s, actor);
        if (s.getStatus() != SubmissionStatus.APPROVED) {
            throw new InvalidStateTransitionException(
                    "Only an APPROVED submission can be published (this one is " + s.getStatus() + ")");
        }

        // 1. validate again, exactly as at submission time
        Category category = s.getCategory();
        Map<String, Category> categories = Map.of(category.getName().toLowerCase(Locale.ROOT), category);
        SubmissionValidator.Validated validated = validator.validate(mapper.toRequest(s), categories);
        NormalizedComponent value = validated.value();

        Component component;
        String version;
        try {
            if (!validated.isUpdate()) {
                // 2. slug uniqueness
                if (components.existsBySlug(value.slug())) {
                    throw new DuplicateResourceException("A component with the slug '" + value.slug()
                            + "' already exists, so this submission cannot be published.");
                }
                // 3-5. create the public record with code, tags and frameworks
                component = components.saveAndFlush(newComponent(value));
                version = versions.recordInitial(component, validated.versionDescription(), s.getId());
            } else {
                component = components.findBySlugAndStatus(validated.updatesSlug(), ComponentStatus.PUBLISHED)
                        .orElseThrow(() -> new DuplicateResourceException("The component '" + validated.updatesSlug()
                                + "' is no longer published, so this update cannot be applied."));
                versions.ensureBaseline(component);   // the code being replaced is kept as a version first
                applyUpdate(component, value);
                version = versions.recordUpdate(component, validated.versionBump(), validated.versionDescription(), s.getId());
                components.saveAndFlush(component);
            }
        } catch (DataIntegrityViolationException ex) {
            throw new DuplicateResourceException("The component could not be published because it conflicts with an existing one.");
        }

        // 6-8. publication state, timestamp and history
        Instant now = Instant.now();
        SubmissionStatus previous = s.getStatus();
        s.moveTo(SubmissionStatus.PUBLISHED);
        s.setPublishedComponent(component);
        s.setPublishedAt(now);
        history.save(new SubmissionHistory(s, previous, SubmissionStatus.PUBLISHED, note, false, actor.label(),
                actor.userId()));
        auditLog.record(actor.userId(), "SUBMISSION_PUBLISH", "SUBMISSION", s.getPublicId(),
                "component=" + component.getSlug() + " version=" + version);
        return new PublishResult(s.getPublicId(), SubmissionStatus.PUBLISHED.name(), component.getSlug(), version);
    }

    private static Component newComponent(NormalizedComponent value) {
        Component component = new Component();
        component.setExternalId("sub-" + UUID.randomUUID().toString().replace("-", "").substring(0, 12));
        component.setSlug(value.slug());
        component.setName(value.name());
        component.setDescription(value.description());
        component.setCategory(value.category());
        component.setAuthorName(value.author());
        component.setLicense(value.license());
        component.setPreviewType(value.previewType());
        component.setFeatured(false);
        component.setPopularity(0);
        component.setStatus(ComponentStatus.PUBLISHED);
        component.setCreatedAt(Instant.now());
        value.frameworks().forEach(component::addFramework);
        value.tags().forEach(component::addTag);
        writeCode(component, value);
        return component;
    }

    /** New metadata and code replace the live values; the old code lives on in its version row. The author is kept. */
    private static void applyUpdate(Component component, NormalizedComponent value) {
        component.setName(value.name());
        component.setDescription(value.description());
        component.setCategory(value.category());
        component.setLicense(value.license());
        component.setPreviewType(value.previewType());
        component.replaceFrameworks(value.frameworks());
        component.replaceTags(value.tags());
        updateCode(component, value);
    }

    /** Updates the existing code rows in place (the unique key on component+framework forbids delete-and-reinsert). */
    private static void updateCode(Component component, NormalizedComponent value) {
        ComponentCode vanilla = null;
        ComponentCode react = null;
        for (ComponentCode code : component.getCodes()) {
            if (CodeBundle.VANILLA.equals(code.getFramework())) {
                vanilla = code;
            } else if (CodeBundle.REACT.equals(code.getFramework())) {
                react = code;
            }
        }
        if (vanilla == null) {
            vanilla = component.addCode(CodeBundle.VANILLA);
        }
        vanilla.setHtmlCode(value.html());
        vanilla.setCssCode(value.css());
        vanilla.setJavascriptCode(value.javascript());
        if (value.react().isEmpty()) {
            if (react != null) {
                component.getCodes().remove(react); // delete only: nothing is inserted for this framework
            }
        } else {
            if (react == null) {
                react = component.addCode(CodeBundle.REACT);
            }
            react.setSourceCode(value.react());
        }
    }

    private static void writeCode(Component component, NormalizedComponent value) {
        ComponentCode vanilla = component.addCode(CodeBundle.VANILLA);
        vanilla.setHtmlCode(value.html());
        vanilla.setCssCode(value.css());
        vanilla.setJavascriptCode(value.javascript());
        if (!value.react().isEmpty()) {
            component.addCode(CodeBundle.REACT).setSourceCode(value.react());
        }
    }
}
