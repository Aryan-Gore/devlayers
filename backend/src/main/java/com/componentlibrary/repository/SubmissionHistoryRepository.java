package com.componentlibrary.repository;

import com.componentlibrary.entity.SubmissionHistory;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface SubmissionHistoryRepository extends JpaRepository<SubmissionHistory, Long> {

    List<SubmissionHistory> findBySubmission_IdOrderByIdAsc(Long submissionId);
}
