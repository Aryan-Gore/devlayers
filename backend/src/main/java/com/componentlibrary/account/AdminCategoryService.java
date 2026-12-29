package com.componentlibrary.account;

import com.componentlibrary.dto.request.AccountRequests;
import com.componentlibrary.dto.response.AccountResponses;
import com.componentlibrary.entity.Category;
import com.componentlibrary.exception.ConflictException;
import com.componentlibrary.exception.ResourceNotFoundException;
import com.componentlibrary.exception.ValidationFailedException;
import com.componentlibrary.repository.CategoryRepository;
import com.componentlibrary.repository.ComponentRepository;
import com.componentlibrary.repository.ComponentSubmissionRepository;
import com.componentlibrary.security.AuthUser;
import com.componentlibrary.service.CacheInvalidator;
import com.componentlibrary.validation.CatalogRules;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Category management for administrators. The slug never changes (URLs and imports depend on it). A category that
 * components or submissions point to cannot be deleted: it can be DISABLED instead, which hides it from the public
 * list and from new submissions while everything already in it keeps working. Public caches are cleared after each
 * change, once the transaction has committed.
 */
@Service
public class AdminCategoryService {

    private final CategoryRepository categories;
    private final ComponentRepository components;
    private final ComponentSubmissionRepository submissions;
    private final AuditLogService audit;
    private final CacheInvalidator caches;
    private final TransactionTemplate tx;

    public AdminCategoryService(CategoryRepository categories, ComponentRepository components,
                                ComponentSubmissionRepository submissions, AuditLogService audit,
                                CacheInvalidator caches, PlatformTransactionManager transactionManager) {
        this.categories = categories;
        this.components = components;
        this.submissions = submissions;
        this.audit = audit;
        this.caches = caches;
        this.tx = new TransactionTemplate(transactionManager);
    }

    @Transactional(readOnly = true)
    public List<AccountResponses.AdminCategory> list() {
        return categories.findAllByOrderByNameAsc().stream().map(this::view).toList();
    }

    public AccountResponses.AdminCategory create(AuthUser actor, AccountRequests.CategoryWrite request) {
        Clean clean = validate(request);
        String slug = slugify(clean.name());
        if (slug.isEmpty() || !CatalogRules.SLUG.matcher(slug).matches()) {
            throw new ValidationFailedException(List.of("name: must contain letters or digits"));
        }
        if (categories.existsByNameIgnoreCase(clean.name())) {
            throw new ConflictException("A category named '" + clean.name() + "' already exists.");
        }
        if (categories.existsBySlug(slug)) {
            throw new ConflictException("A category with a very similar name already exists (slug '" + slug + "').");
        }
        AccountResponses.AdminCategory created;
        try {
            created = tx.execute(status -> {
                Category category = new Category();
                category.setName(clean.name());
                category.setSlug(slug);
                category.setDescription(clean.description());
                category.setEnabled(true);
                Category saved = categories.saveAndFlush(category);
                audit.record(actor.id(), "CATEGORY_CREATED", "CATEGORY", String.valueOf(saved.getId()), saved.getName());
                return view(saved);
            });
        } catch (DataIntegrityViolationException ex) {
            throw new ConflictException("A category with this name already exists.");
        }
        caches.clearAll();
        return created;
    }

    public AccountResponses.AdminCategory update(AuthUser actor, Long id, AccountRequests.CategoryWrite request) {
        Clean clean = validate(request);
        AccountResponses.AdminCategory updated;
        try {
            updated = tx.execute(status -> {
                Category category = categories.findById(id)
                        .orElseThrow(() -> new ResourceNotFoundException("Category not found"));
                categories.findByNameIgnoreCase(clean.name()).ifPresent(other -> {
                    if (!other.getId().equals(category.getId())) {
                        throw new ConflictException("A category named '" + clean.name() + "' already exists.");
                    }
                });
                List<String> changes = new ArrayList<>();
                if (!category.getName().equals(clean.name())) {
                    changes.add("name '" + category.getName() + "' -> '" + clean.name() + "'");
                    category.setName(clean.name());
                }
                String oldDescription = category.getDescription() == null ? "" : category.getDescription();
                String newDescription = clean.description() == null ? "" : clean.description();
                if (!oldDescription.equals(newDescription)) {
                    changes.add("description changed");
                    category.setDescription(clean.description());
                }
                if (request.enabled() != null && request.enabled() != category.isEnabled()) {
                    changes.add(request.enabled() ? "enabled" : "disabled");
                    category.setEnabled(request.enabled());
                }
                categories.saveAndFlush(category);
                if (!changes.isEmpty()) {
                    audit.record(actor.id(), "CATEGORY_UPDATED", "CATEGORY", String.valueOf(id), String.join("; ", changes));
                }
                return view(category);
            });
        } catch (DataIntegrityViolationException ex) {
            throw new ConflictException("A category with this name already exists.");
        }
        caches.clearAll();
        return updated;
    }

    public void delete(AuthUser actor, Long id) {
        try {
            tx.executeWithoutResult(status -> {
                Category category = categories.findById(id)
                        .orElseThrow(() -> new ResourceNotFoundException("Category not found"));
                long usedByComponents = components.countByCategory_Id(id);
                long usedBySubmissions = submissions.countByCategory_Id(id);
                if (usedByComponents + usedBySubmissions > 0) {
                    throw new ConflictException("This category is used by " + usedByComponents + " component(s) and "
                            + usedBySubmissions + " submission(s), so it cannot be deleted. Disable it instead.");
                }
                categories.delete(category);
                categories.flush();
                audit.record(actor.id(), "CATEGORY_DELETED", "CATEGORY", String.valueOf(id), category.getName());
            });
        } catch (DataIntegrityViolationException ex) {
            // something started using it between the check and the delete: the foreign key said no
            throw new ConflictException("This category is in use, so it cannot be deleted. Disable it instead.");
        }
        caches.clearAll();
    }

    private AccountResponses.AdminCategory view(Category category) {
        return new AccountResponses.AdminCategory(category.getId(), category.getName(), category.getSlug(),
                category.getDescription(), category.isEnabled(), components.countByCategory_Id(category.getId()),
                submissions.countByCategory_Id(category.getId()), category.getCreatedAt());
    }

    private record Clean(String name, String description) {
    }

    private static Clean validate(AccountRequests.CategoryWrite request) {
        if (request == null) {
            throw new ValidationFailedException(List.of("a request body is required"));
        }
        List<String> problems = new ArrayList<>();
        String name = request.name() == null ? "" : request.name().trim().replaceAll("\\s+", " ");
        if (name.length() < 2 || name.length() > 60) {
            problems.add("name: must be 2 to 60 characters");
        } else if (name.chars().anyMatch(Character::isISOControl)) {
            problems.add("name: contains control characters");
        }
        String description = request.description() == null || request.description().isBlank()
                ? null : request.description().trim();
        if (description != null) {
            if (description.length() > 255) {
                problems.add("description: at most 255 characters");
            } else if (description.chars().anyMatch(Character::isISOControl)) {
                problems.add("description: contains control characters");
            }
        }
        if (!problems.isEmpty()) {
            throw new ValidationFailedException(problems);
        }
        return new Clean(name, description);
    }

    static String slugify(String name) {
        String ascii = Normalizer.normalize(name, Normalizer.Form.NFD).replaceAll("\\p{M}+", "").toLowerCase(Locale.ROOT);
        String slug = ascii.replaceAll("[^a-z0-9]+", "-").replaceAll("^-+|-+$", "");
        if (slug.length() > 80) {
            slug = slug.substring(0, 80).replaceAll("-+$", "");
        }
        return slug;
    }
}
