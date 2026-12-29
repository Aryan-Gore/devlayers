package com.componentlibrary.repository;

import com.componentlibrary.entity.Category;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;

public interface CategoryRepository extends JpaRepository<Category, Long> {

    Optional<Category> findBySlug(String slug);

    Optional<Category> findByNameIgnoreCase(String name);

    List<Category> findAllByOrderByNameAsc();

    /** What the public sees and what contributors can pick. */
    List<Category> findAllByEnabledTrueOrderByNameAsc();

    Optional<Category> findBySlugAndEnabledTrue(String slug);

    boolean existsBySlug(String slug);

    boolean existsByNameIgnoreCase(String name);

    /** Per category: how many published components it has and their combined popularity. */
    @Query("""
            select c.id as categoryId, count(k) as total, coalesce(sum(k.popularity), 0L) as popularity
            from Category c left join Component k on k.category = c and k.status = com.componentlibrary.entity.ComponentStatus.PUBLISHED
            group by c.id
            """)
    List<CategoryStats> findStats();

    interface CategoryStats {
        Long getCategoryId();

        long getTotal();

        long getPopularity();
    }
}
