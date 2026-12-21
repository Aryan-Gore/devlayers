package com.componentlibrary.repository;

import com.componentlibrary.dto.response.VersionSummary;
import com.componentlibrary.entity.ComponentVersion;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface ComponentVersionRepository extends JpaRepository<ComponentVersion, Long> {

    /** Lightweight list: the code columns are NOT loaded. Newest version first. */
    @Query("""
            select new com.componentlibrary.dto.response.VersionSummary(v.versionNumber, v.versionDescription, v.createdAt, false)
            from ComponentVersion v
            where v.component.id = :componentId
            order by v.major desc, v.minor desc, v.patch desc
            """)
    List<VersionSummary> findSummaries(@Param("componentId") Long componentId);

    Optional<ComponentVersion> findByComponent_IdAndVersionNumber(Long componentId, String versionNumber);

    boolean existsByComponent_Id(Long componentId);

    boolean existsByContentHash(String contentHash);

    @Query("""
            select v.versionNumber from ComponentVersion v
            where v.component.id = :componentId
            order by v.major desc, v.minor desc, v.patch desc
            """)
    List<String> findVersionNumbersNewestFirst(@Param("componentId") Long componentId);
}
