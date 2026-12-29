package com.componentlibrary.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;

/** Append-only record of a status change. Rows are never updated. */
@Entity
@Table(name = "submission_history")
public class SubmissionHistory {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "submission_id", nullable = false, updatable = false)
    private ComponentSubmission submission;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "previous_status", length = 20, updatable = false)
    private SubmissionStatus previousStatus;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "new_status", nullable = false, length = 20, updatable = false)
    private SubmissionStatus newStatus;

    @Column(name = "feedback", length = 1000, updatable = false)
    private String feedback;

    @Column(name = "feedback_public", nullable = false, updatable = false)
    private boolean feedbackPublic;

    @Column(name = "changed_by", nullable = false, length = 60, updatable = false)
    private String changedBy;

    /** The account that made the change (NULL for the contributor's own first entry and for legacy rows). */
    @Column(name = "actor_user_id", updatable = false)
    private Long actorUserId;

    @Column(name = "changed_at", nullable = false, updatable = false)
    private Instant changedAt;

    protected SubmissionHistory() {
    }

    public SubmissionHistory(ComponentSubmission submission, SubmissionStatus previousStatus, SubmissionStatus newStatus,
                             String feedback, boolean feedbackPublic, String changedBy) {
        this.submission = submission;
        this.previousStatus = previousStatus;
        this.newStatus = newStatus;
        this.feedback = feedback;
        this.feedbackPublic = feedbackPublic;
        this.changedBy = changedBy;
    }

    public SubmissionHistory(ComponentSubmission submission, SubmissionStatus previousStatus, SubmissionStatus newStatus,
                             String feedback, boolean feedbackPublic, String changedBy, Long actorUserId) {
        this(submission, previousStatus, newStatus, feedback, feedbackPublic, changedBy);
        this.actorUserId = actorUserId;
    }

    @PrePersist
    void onCreate() {
        if (changedAt == null) {
            changedAt = Instant.now();
        }
    }

    public Long getId() { return id; }
    public SubmissionStatus getPreviousStatus() { return previousStatus; }
    public SubmissionStatus getNewStatus() { return newStatus; }
    public String getFeedback() { return feedback; }
    public boolean isFeedbackPublic() { return feedbackPublic; }
    public String getChangedBy() { return changedBy; }
    public Long getActorUserId() { return actorUserId; }
    public Instant getChangedAt() { return changedAt; }
}
