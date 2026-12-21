package com.componentlibrary.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;

import java.time.Instant;

/** One immutable published version with its own copy of the code. */
@Entity
@Table(name = "component_versions")
public class ComponentVersion {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "component_id", nullable = false, updatable = false)
    private Component component;

    @Column(name = "version_number", nullable = false, length = 20, updatable = false)
    private String versionNumber;

    @Column(name = "major_number", nullable = false, updatable = false)
    private int major;

    @Column(name = "minor_number", nullable = false, updatable = false)
    private int minor;

    @Column(name = "patch_number", nullable = false, updatable = false)
    private int patch;

    @Column(name = "version_description", nullable = false, length = 300, updatable = false)
    private String versionDescription;

    @Column(name = "content_hash", length = 64, updatable = false)
    private String contentHash;

    @Column(name = "html_code", columnDefinition = "LONGTEXT", updatable = false)
    private String htmlCode;

    @Column(name = "css_code", columnDefinition = "LONGTEXT", updatable = false)
    private String cssCode;

    @Column(name = "javascript_code", columnDefinition = "LONGTEXT", updatable = false)
    private String javascriptCode;

    @Column(name = "react_code", columnDefinition = "LONGTEXT", updatable = false)
    private String reactCode;

    @Column(name = "source_submission_id", updatable = false)
    private Long sourceSubmissionId;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected ComponentVersion() {
    }

    public ComponentVersion(Component component, SemVer version, String description, String contentHash,
                            String html, String css, String javascript, String react, Long sourceSubmissionId) {
        this.component = component;
        this.versionNumber = version.toString();
        this.major = version.major();
        this.minor = version.minor();
        this.patch = version.patch();
        this.versionDescription = description;
        this.contentHash = contentHash;
        this.htmlCode = html;
        this.cssCode = css;
        this.javascriptCode = javascript;
        this.reactCode = react;
        this.sourceSubmissionId = sourceSubmissionId;
    }

    @PrePersist
    void onCreate() {
        if (createdAt == null) {
            createdAt = Instant.now();
        }
    }

    public Long getId() { return id; }
    public Component getComponent() { return component; }
    public String getVersionNumber() { return versionNumber; }
    public String getVersionDescription() { return versionDescription; }
    public String getContentHash() { return contentHash; }
    public String getHtmlCode() { return htmlCode; }
    public String getCssCode() { return cssCode; }
    public String getJavascriptCode() { return javascriptCode; }
    public String getReactCode() { return reactCode; }
    public Instant getCreatedAt() { return createdAt; }
}
