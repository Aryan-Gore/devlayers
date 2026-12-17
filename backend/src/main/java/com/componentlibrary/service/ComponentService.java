package com.componentlibrary.service;

import com.componentlibrary.dto.response.ComponentResponse;
import com.componentlibrary.dto.response.FacetItem;
import com.componentlibrary.dto.response.FacetsResponse;
import com.componentlibrary.dto.response.PageResponse;
import com.componentlibrary.dto.response.PaginationResponse;
import com.componentlibrary.dto.response.StatsResponse;
import com.componentlibrary.entity.Component;
import com.componentlibrary.entity.ComponentStatus;
import com.componentlibrary.exception.ResourceNotFoundException;
import com.componentlibrary.mapper.ComponentMapper;
import com.componentlibrary.mapper.ComponentMapper.CodeLevel;
import com.componentlibrary.repository.CategoryRepository;
import com.componentlibrary.repository.ComponentRepository;
import com.componentlibrary.repository.NameCount;
import com.componentlibrary.specification.ComponentSpecifications;
import com.componentlibrary.validation.CatalogRules;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Read-side catalog logic. Only PUBLISHED components are ever returned. */
@Service
@Transactional(readOnly = true)
public class ComponentService {

    private static final int MAX_LIST = 50;

    private final ComponentRepository components;
    private final CategoryRepository categories;
    private final ComponentMapper mapper;

    public ComponentService(ComponentRepository components, CategoryRepository categories, ComponentMapper mapper) {
        this.components = components;
        this.categories = categories;
        this.mapper = mapper;
    }

    /** Database-level filtering, sorting and pagination. */
    public PageResponse<ComponentResponse> search(ComponentQuery query) {
        Specification<Component> spec = Specification.where(ComponentSpecifications.hasStatus(ComponentStatus.PUBLISHED));
        if (!query.search().isEmpty()) {
            spec = spec.and(ComponentSpecifications.matchesSearch(query.search()));
        }
        if (!query.category().isEmpty()) {
            spec = spec.and(ComponentSpecifications.inCategory(query.category()));
        }
        if (query.featured() != null) {
            spec = spec.and(ComponentSpecifications.isFeatured(query.featured()));
        }
        if (!query.ids().isEmpty()) {
            spec = spec.and(ComponentSpecifications.hasExternalIds(query.ids()));
        }
        for (String framework : query.frameworks()) {
            spec = spec.and(ComponentSpecifications.hasFramework(framework));
        }
        for (String tag : query.tags()) {
            spec = spec.and(ComponentSpecifications.hasTag(tag));
        }

        Pageable pageable = PageRequest.of(query.page(), query.size(), sortFor(query));
        Page<Component> page = components.findAll(spec, pageable);
        CodeLevel level = query.includeCode() ? CodeLevel.PREVIEW : CodeLevel.NONE;
        List<ComponentResponse> data = page.getContent().stream().map(c -> mapper.toResponse(c, level)).toList();
        return new PageResponse<>(data, pagination(page));
    }

    @Cacheable(cacheNames = "componentDetail", key = "#slug")
    public ComponentResponse getBySlug(String slug) {
        Component component = components.findBySlugAndStatus(slug, ComponentStatus.PUBLISHED)
                .orElseThrow(() -> new ResourceNotFoundException("Component not found"));
        return mapper.toResponse(component, CodeLevel.FULL);
    }

    @Cacheable(cacheNames = "componentLists", key = "'featured-' + #limit")
    public List<ComponentResponse> featured(int limit) {
        Specification<Component> spec = Specification.where(ComponentSpecifications.hasStatus(ComponentStatus.PUBLISHED))
                .and(ComponentSpecifications.isFeatured(true));
        return top(spec, limit, Sort.by(Sort.Order.desc("popularity"), Sort.Order.asc("name"), Sort.Order.asc("slug")));
    }

    @Cacheable(cacheNames = "componentLists", key = "'popular-' + #limit")
    public List<ComponentResponse> popular(int limit) {
        Specification<Component> spec = Specification.where(ComponentSpecifications.hasStatus(ComponentStatus.PUBLISHED));
        return top(spec, limit, Sort.by(Sort.Order.desc("popularity"), Sort.Order.asc("name"), Sort.Order.asc("slug")));
    }

    @Cacheable(cacheNames = "componentLists", key = "'recent-' + #limit")
    public List<ComponentResponse> recent(int limit) {
        Specification<Component> spec = Specification.where(ComponentSpecifications.hasStatus(ComponentStatus.PUBLISHED));
        return top(spec, limit, Sort.by(Sort.Order.desc("createdAt"), Sort.Order.asc("name"), Sort.Order.asc("slug")));
    }

    /** Same category scores 2, every shared tag scores 1; ties by popularity then slug. */
    @Cacheable(cacheNames = "componentLists", key = "'related-' + #slug + '-' + #limit")
    public List<ComponentResponse> related(String slug, int limit) {
        Component current = components.findBySlugAndStatus(slug, ComponentStatus.PUBLISHED)
                .orElseThrow(() -> new ResourceNotFoundException("Component not found"));
        Set<String> tags = new HashSet<>();
        current.getTags().forEach(t -> tags.add(t.getTag()));
        if (tags.isEmpty()) {
            tags.add("");
        }
        List<Component> candidates = components.findRelatedCandidates(ComponentStatus.PUBLISHED, slug,
                current.getCategory().getId(), tags, PageRequest.of(0, 200, Sort.by(Sort.Order.desc("popularity"))));

        Map<Component, Integer> scores = new HashMap<>();
        for (Component candidate : candidates) {
            int score = candidate.getCategory().getId().equals(current.getCategory().getId()) ? 2 : 0;
            for (var tag : candidate.getTags()) {
                if (tags.contains(tag.getTag())) {
                    score++;
                }
            }
            scores.put(candidate, score);
        }
        List<Component> ranked = new ArrayList<>(candidates);
        ranked.removeIf(c -> scores.get(c) == 0);
        ranked.sort((a, b) -> {
            int byScore = Integer.compare(scores.get(b), scores.get(a));
            if (byScore != 0) {
                return byScore;
            }
            int byPopularity = Integer.compare(b.getPopularity(), a.getPopularity());
            return byPopularity != 0 ? byPopularity : a.getSlug().compareTo(b.getSlug());
        });
        return ranked.stream().limit(clampLimit(limit)).map(c -> mapper.toResponse(c, CodeLevel.PREVIEW)).toList();
    }

    @Cacheable(cacheNames = "facets", key = "#maxTags")
    public FacetsResponse facets(int maxTags) {
        List<FacetItem> categoryFacets = components.countByCategory(ComponentStatus.PUBLISHED).stream()
                .map(row -> new FacetItem(row.getName(), row.getTotal()))
                .sorted((a, b) -> a.name().compareToIgnoreCase(b.name()))
                .toList();

        Map<String, Long> frameworkCounts = new HashMap<>();
        for (NameCount row : components.countByFramework(ComponentStatus.PUBLISHED)) {
            frameworkCounts.put(row.getName(), row.getTotal());
        }
        List<FacetItem> frameworkFacets = CatalogRules.FRAMEWORKS.stream()
                .map(name -> new FacetItem(name, frameworkCounts.getOrDefault(name, 0L)))
                .toList();

        int limit = Math.max(1, Math.min(maxTags, 100));
        List<FacetItem> tagFacets = components.topTags(ComponentStatus.PUBLISHED, PageRequest.of(0, limit)).stream()
                .map(row -> new FacetItem(row.getName(), row.getTotal()))
                .toList();
        return new FacetsResponse(categoryFacets, frameworkFacets, tagFacets);
    }

    @Cacheable(cacheNames = "stats", key = "'stats'")
    public StatsResponse stats() {
        long total = components.countByStatus(ComponentStatus.PUBLISHED);
        long usedCategories = components.countByCategory(ComponentStatus.PUBLISHED).stream()
                .filter(row -> row.getTotal() > 0).count();
        return new StatsResponse(total, usedCategories,
                components.countDistinctFrameworks(ComponentStatus.PUBLISHED),
                components.countDistinctTags(ComponentStatus.PUBLISHED));
    }

    private List<ComponentResponse> top(Specification<Component> spec, int limit, Sort sort) {
        Page<Component> page = components.findAll(spec, PageRequest.of(0, clampLimit(limit), sort));
        return page.getContent().stream().map(c -> mapper.toResponse(c, CodeLevel.PREVIEW)).toList();
    }

    private static int clampLimit(int limit) {
        return Math.max(1, Math.min(limit, MAX_LIST));
    }

    /** Requested sort first, then name and slug so the order is always deterministic. */
    private static Sort sortFor(ComponentQuery query) {
        Sort.Order primary = query.ascending() ? Sort.Order.asc(query.sortField()) : Sort.Order.desc(query.sortField());
        List<Sort.Order> orders = new ArrayList<>();
        orders.add(primary);
        if (!"name".equals(query.sortField())) {
            orders.add(Sort.Order.asc("name"));
        }
        orders.add(Sort.Order.asc("slug"));
        return Sort.by(orders);
    }

    private static PaginationResponse pagination(Page<?> page) {
        return new PaginationResponse(
                page.getNumber(),
                page.getNumber() + 1,
                page.getSize(),
                page.getTotalElements(),
                page.getTotalPages(),
                page.hasNext(),
                page.hasPrevious());
    }
}
