package com.componentlibrary.repository;

import com.componentlibrary.entity.Component;
import com.componentlibrary.entity.ComponentStatus;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface ComponentRepository extends JpaRepository<Component, Long>, JpaSpecificationExecutor<Component> {

    Optional<Component> findBySlug(String slug);

    Optional<Component> findBySlugAndStatus(String slug, ComponentStatus status);

    boolean existsBySlug(String slug);

    Optional<Component> findByExternalId(String externalId);

    long countByCategory_Id(Long categoryId);

    boolean existsByExternalId(String externalId);

    @Query("select c.slug from Component c where c.slug in :slugs")
    List<String> findExistingSlugs(@Param("slugs") Collection<String> slugs);

    @Query("select c.externalId from Component c where c.externalId in :ids")
    List<String> findExistingExternalIds(@Param("ids") Collection<String> ids);

    long countByStatus(ComponentStatus status);

    @Query("""
            select c.name as name, count(k) as total
            from Category c left join Component k on k.category = c and k.status = :status
            where c.enabled = true
            group by c.name
            """)
    List<NameCount> countByCategory(@Param("status") ComponentStatus status);

    @Query("""
            select f.framework as name, count(f) as total
            from ComponentFramework f
            where f.component.status = :status
            group by f.framework
            """)
    List<NameCount> countByFramework(@Param("status") ComponentStatus status);

    @Query("""
            select t.tag as name, count(t) as total
            from ComponentTag t
            where t.component.status = :status
            group by t.tag
            order by count(t) desc, t.tag asc
            """)
    List<NameCount> topTags(@Param("status") ComponentStatus status, Pageable pageable);

    @Query("select count(distinct t.tag) from ComponentTag t where t.component.status = :status")
    long countDistinctTags(@Param("status") ComponentStatus status);

    @Query("select count(distinct f.framework) from ComponentFramework f where f.component.status = :status")
    long countDistinctFrameworks(@Param("status") ComponentStatus status);

    /** Candidates for "related components": same category or sharing at least one tag. */
    @Query("""
            select distinct c from Component c
            where c.status = :status and c.slug <> :slug
              and (c.category.id = :categoryId
                   or exists (select 1 from ComponentTag t where t.component = c and t.tag in :tags))
            """)
    List<Component> findRelatedCandidates(@Param("status") ComponentStatus status,
                                          @Param("slug") String slug,
                                          @Param("categoryId") Long categoryId,
                                          @Param("tags") Collection<String> tags,
                                          Pageable pageable);
}
