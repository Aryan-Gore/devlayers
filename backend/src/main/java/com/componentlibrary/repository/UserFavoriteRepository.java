package com.componentlibrary.repository;

import com.componentlibrary.entity.Component;
import com.componentlibrary.entity.UserFavorite;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface UserFavoriteRepository extends JpaRepository<UserFavorite, Long> {

    boolean existsByUser_IdAndComponent_Id(Long userId, Long componentId);

    long countByUser_Id(Long userId);

    /** Saved components that are still public (what the dashboard shows). */
    @Query("select count(f) from UserFavorite f where f.user.id = :userId "
            + "and f.component.status = com.componentlibrary.entity.ComponentStatus.PUBLISHED")
    long countPublished(@Param("userId") Long userId);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("delete from UserFavorite f where f.user.id = :userId and f.component.id = :componentId")
    int deleteFavorite(@Param("userId") Long userId, @Param("componentId") Long componentId);

    /** Public ids of everything the user saved, newest first (the frontend uses this to draw the heart icons). */
    @Query("select f.component.externalId from UserFavorite f where f.user.id = :userId "
            + "and f.component.status = com.componentlibrary.entity.ComponentStatus.PUBLISHED "
            + "order by f.createdAt desc, f.id desc")
    java.util.List<String> findComponentIds(@Param("userId") Long userId);

    @Query(value = "select f.component from UserFavorite f where f.user.id = :userId "
            + "and f.component.status = com.componentlibrary.entity.ComponentStatus.PUBLISHED "
            + "order by f.createdAt desc, f.id desc",
            countQuery = "select count(f) from UserFavorite f where f.user.id = :userId "
                    + "and f.component.status = com.componentlibrary.entity.ComponentStatus.PUBLISHED")
    Page<Component> findComponents(@Param("userId") Long userId, Pageable pageable);
}
