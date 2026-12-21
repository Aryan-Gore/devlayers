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

/** Contributor code, stored as inert text. It is never executed on the server. */
@Entity
@Table(name = "submission_code")
public class SubmissionCode {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "submission_id", nullable = false)
    private ComponentSubmission submission;

    @Column(name = "framework", nullable = false, length = 20)
    private String framework;

    @Column(name = "html_code", columnDefinition = "LONGTEXT")
    private String htmlCode;

    @Column(name = "css_code", columnDefinition = "LONGTEXT")
    private String cssCode;

    @Column(name = "javascript_code", columnDefinition = "LONGTEXT")
    private String javascriptCode;

    @Column(name = "source_code", columnDefinition = "LONGTEXT")
    private String sourceCode;

    protected SubmissionCode() {
    }

    public SubmissionCode(ComponentSubmission submission, String framework) {
        this.submission = submission;
        this.framework = framework;
    }

    public Long getId() { return id; }
    public String getFramework() { return framework; }
    public String getHtmlCode() { return htmlCode; }
    public void setHtmlCode(String htmlCode) { this.htmlCode = htmlCode; }
    public String getCssCode() { return cssCode; }
    public void setCssCode(String cssCode) { this.cssCode = cssCode; }
    public String getJavascriptCode() { return javascriptCode; }
    public void setJavascriptCode(String javascriptCode) { this.javascriptCode = javascriptCode; }
    public String getSourceCode() { return sourceCode; }
    public void setSourceCode(String sourceCode) { this.sourceCode = sourceCode; }
}
