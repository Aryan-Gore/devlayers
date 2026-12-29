package com.componentlibrary.repository;

import com.componentlibrary.entity.ComponentSubmission;
import com.componentlibrary.entity.SubmissionStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface ComponentSubmissionRepository
        extends JpaRepository<ComponentSubmission, Long>, JpaSpecificationExecutor<ComponentSubmission> {

    Optional<ComponentSubmission> findByPublicId(String publicId);

    /** Row lock so two moderators cannot move the same submission at the same time. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from ComponentSubmission s where s.publicId = :publicId")
    Optional<ComponentSubmission> findByPublicIdForUpdate(@Param("publicId") String publicId);

    boolean existsByActiveSlug(String activeSlug);

    long countByCategory_Id(Long categoryId);

    long countByOwner_IdAndStatus(Long ownerId, SubmissionStatus status);

    @Query("select s.status as name, count(s) as total from ComponentSubmission s where s.owner.id = :ownerId group by s.status")
    List<StatusCount> countByStatusForOwner(@Param("ownerId") Long ownerId);

    /** A contributor's published work, newest first (public profile). */
    @Query("select s from ComponentSubmission s where s.owner.id = :ownerId "
            + "and s.status = com.componentlibrary.entity.SubmissionStatus.PUBLISHED and s.publishedComponent is not null "
            + "order by s.publishedAt desc, s.id desc")
    List<ComponentSubmission> findPublishedByOwner(@Param("ownerId") Long ownerId, org.springframework.data.domain.Pageable pageable);

    boolean existsByContentHashAndStatusIn(String contentHash, Collection<SubmissionStatus> statuses);

    /** Same, ignoring one submission: used when a contributor edits their own submission. */
    boolean existsByContentHashAndStatusInAndIdNot(String contentHash, Collection<SubmissionStatus> statuses, Long id);

    long countByOwner_Id(Long ownerId);

    @Query("select s.status as name, count(s) as total from ComponentSubmission s group by s.status")
    List<StatusCount> countByStatus();

    interface StatusCount {
        SubmissionStatus getName();

        long getTotal();
    }
}
