package com.componentlibrary.service;

import com.componentlibrary.dto.response.CategoryResponse;
import com.componentlibrary.entity.Category;
import com.componentlibrary.exception.ResourceNotFoundException;
import com.componentlibrary.repository.CategoryRepository;
import com.componentlibrary.repository.CategoryRepository.CategoryStats;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@Transactional(readOnly = true)
public class CategoryService {

    private final CategoryRepository categories;

    public CategoryService(CategoryRepository categories) {
        this.categories = categories;
    }

    /** The enabled categories with how many published components each has, most popular first. */
    @Cacheable(cacheNames = "categories", key = "'list'")
    public List<CategoryResponse> list() {
        Map<Long, CategoryStats> stats = new HashMap<>();
        for (CategoryStats row : categories.findStats()) {
            stats.put(row.getCategoryId(), row);
        }
        return categories.findAllByEnabledTrueOrderByNameAsc().stream()
                .map(category -> toResponse(category, stats.get(category.getId())))
                .sorted((a, b) -> {
                    int byPopularity = Long.compare(b.popularity(), a.popularity());
                    return byPopularity != 0 ? byPopularity : a.name().compareToIgnoreCase(b.name());
                })
                .toList();
    }

    @Cacheable(cacheNames = "categories", key = "'slug-' + #slug")
    public CategoryResponse getBySlug(String slug) {
        Category category = categories.findBySlugAndEnabledTrue(slug)
                .orElseThrow(() -> new ResourceNotFoundException("Category not found"));
        CategoryStats stats = categories.findStats().stream()
                .filter(row -> row.getCategoryId().equals(category.getId()))
                .findFirst().orElse(null);
        return toResponse(category, stats);
    }

    private static CategoryResponse toResponse(Category category, CategoryStats stats) {
        return new CategoryResponse(category.getName(), category.getSlug(), category.getDescription(),
                stats == null ? 0 : stats.getTotal(), stats == null ? 0 : stats.getPopularity());
    }
}
