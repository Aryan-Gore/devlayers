package com.componentlibrary.entity;

import com.componentlibrary.exception.InvalidStateTransitionException;
import jakarta.persistence.CascadeType;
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
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import org.hibernate.annotations.BatchSize;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

/** A community submission. Kept apart from the public catalog: it is only copied there by the publishing step. */
@Entity
@Table(name = "component_submissions")
public class ComponentSubmission {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "public_id", nullable = false, length = 36, updatable = false)
    private String publicId;

    @Column(name = "name", nullable = false, length = 60)
    private String name;

    @Column(name = "slug", nullable = false, length = 60)
    private String slug;

    @Column(name = "description", nullable = false, length = 300)
    private String description;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "category_id", nullable = false)
    private Category category;

    @Column(name = "author_name", nullable = false, length = 80)
    private String authorName;

    @Column(name = "license", nullable = false, length = 40)
    private String license;

    @Column(name = "preview_type", nullable = false, length = 20)
    private String previewType;

    @Column(name = "frameworks", nullable = false, length = 60)
    private String frameworks;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "status", nullable = false, length = 20)
    private SubmissionStatus status = SubmissionStatus.PENDING;

    @Column(name = "tracking_token_hash", nullable = false, length = 64, updatable = false)
    private String trackingTokenHash;

    @Column(name = "tracking_expires_at", nullable = false)
    private Instant trackingExpiresAt;

    @Column(name = "updates_slug", length = 60)
    private String updatesSlug;

    @Column(name = "version_bump", length = 10)
    private String versionBump;

    @Column(name = "version_description", length = 300)
    private String versionDescription;

    @Column(name = "content_hash", nullable = false, length = 64)
    private String contentHash;

    @Column(name = "active_slug", length = 60)
    private String activeSlug;

    @Column(name = "claimed_by", length = 40)
    private String claimedBy;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "published_component_id")
    private Component publishedComponent;

    @Column(name = "submitted_at", nullable = false, updatable = false)
    private Instant submittedAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @Column(name = "reviewed_at")
    private Instant reviewedAt;

    @Column(name = "published_at")
    private Instant publishedAt;

    @Column(name = "rejection_reason", length = 1000)
    private String rejectionReason;

    @OneToMany(mappedBy = "submission", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("id ASC")
    @BatchSize(size = 100)
    private List<SubmissionTag> tags = new ArrayList<>();

    @OneToMany(mappedBy = "submission", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("id ASC")
    @BatchSize(size = 100)
    private List<SubmissionCode> codes = new ArrayList<>();

    @PrePersist
    void onCreate() {
        Instant now = Instant.now();
        if (submittedAt == null) {
            submittedAt = now;
        }
        updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = Instant.now();
    }

    /** The only way to change the status: illegal moves throw, and closed submissions release their slug. */
    public void moveTo(SubmissionStatus next) {
        if (!status.canMoveTo(next)) {
            throw new InvalidStateTransitionException(
                    "A submission that is " + status + " cannot become " + next);
        }
        status = next;
        if (!next.isOpen()) {
            activeSlug = null;
        }
    }

    public void addTag(String tag) {
        tags.add(new SubmissionTag(this, tag));
    }

    public SubmissionCode addCode(String bundle) {
        SubmissionCode code = new SubmissionCode(this, bundle);
        codes.add(code);
        return code;
    }

    public Long getId() { return id; }
    public String getPublicId() { return publicId; }
    public void setPublicId(String publicId) { this.publicId = publicId; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getSlug() { return slug; }
    public void setSlug(String slug) { this.slug = slug; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public Category getCategory() { return category; }
    public void setCategory(Category category) { this.category = category; }
    public String getAuthorName() { return authorName; }
    public void setAuthorName(String authorName) { this.authorName = authorName; }
    public String getLicense() { return license; }
    public void setLicense(String license) { this.license = license; }
    public String getPreviewType() { return previewType; }
    public void setPreviewType(String previewType) { this.previewType = previewType; }
    public String getFrameworks() { return frameworks; }
    public void setFrameworks(String frameworks) { this.frameworks = frameworks; }
    public SubmissionStatus getStatus() { return status; }
    public String getTrackingTokenHash() { return trackingTokenHash; }
    public void setTrackingTokenHash(String trackingTokenHash) { this.trackingTokenHash = trackingTokenHash; }
    public Instant getTrackingExpiresAt() { return trackingExpiresAt; }
    public void setTrackingExpiresAt(Instant trackingExpiresAt) { this.trackingExpiresAt = trackingExpiresAt; }
    public String getUpdatesSlug() { return updatesSlug; }
    public void setUpdatesSlug(String updatesSlug) { this.updatesSlug = updatesSlug; }
    public String getVersionBump() { return versionBump; }
    public void setVersionBump(String versionBump) { this.versionBump = versionBump; }
    public String getVersionDescription() { return versionDescription; }
    public void setVersionDescription(String versionDescription) { this.versionDescription = versionDescription; }
    public String getContentHash() { return contentHash; }
    public void setContentHash(String contentHash) { this.contentHash = contentHash; }
    public String getActiveSlug() { return activeSlug; }
    public void setActiveSlug(String activeSlug) { this.activeSlug = activeSlug; }
    public String getClaimedBy() { return claimedBy; }
    public void setClaimedBy(String claimedBy) { this.claimedBy = claimedBy; }
    public Component getPublishedComponent() { return publishedComponent; }
    public void setPublishedComponent(Component publishedComponent) { this.publishedComponent = publishedComponent; }
    public Instant getSubmittedAt() { return submittedAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public Instant getReviewedAt() { return reviewedAt; }
    public void setReviewedAt(Instant reviewedAt) { this.reviewedAt = reviewedAt; }
    public Instant getPublishedAt() { return publishedAt; }
    public void setPublishedAt(Instant publishedAt) { this.publishedAt = publishedAt; }
    public String getRejectionReason() { return rejectionReason; }
    public void setRejectionReason(String rejectionReason) { this.rejectionReason = rejectionReason; }
    public List<SubmissionTag> getTags() { return tags; }
    public List<SubmissionCode> getCodes() { return codes; }
}
