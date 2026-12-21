package com.componentlibrary.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

@Entity
@Table(name = "submission_tags")
public class SubmissionTag {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "submission_id", nullable = false)
    private ComponentSubmission submission;

    @Column(name = "tag", nullable = false, length = 40)
    private String tag;

    protected SubmissionTag() {
    }

    public SubmissionTag(ComponentSubmission submission, String tag) {
        this.submission = submission;
        this.tag = tag;
    }

    public Long getId() { return id; }
    public String getTag() { return tag; }
}
