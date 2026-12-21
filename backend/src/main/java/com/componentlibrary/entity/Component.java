package com.componentlibrary.entity;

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

@Entity
@Table(name = "components")
public class Component {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "external_id", nullable = false, length = 64, updatable = false)
    private String externalId;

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

    @Column(name = "featured", nullable = false)
    private boolean featured;

    @Column(name = "popularity", nullable = false)
    private int popularity;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR) // stored as VARCHAR (not a native MySQL enum) to match the Flyway schema
    @Column(name = "status", nullable = false, length = 20)
    private ComponentStatus status = ComponentStatus.PUBLISHED;

    @Column(name = "current_version", nullable = false, length = 20)
    private String currentVersion = "1.0.0";

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @OneToMany(mappedBy = "component", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("id ASC")
    @BatchSize(size = 100)
    private List<ComponentTag> tags = new ArrayList<>();

    @OneToMany(mappedBy = "component", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("id ASC")
    @BatchSize(size = 100)
    private List<ComponentFramework> frameworks = new ArrayList<>();

    @OneToMany(mappedBy = "component", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("id ASC")
    @BatchSize(size = 100)
    private List<ComponentCode> codes = new ArrayList<>();

    @PrePersist
    void onCreate() {
        Instant now = Instant.now();
        if (createdAt == null) {
            createdAt = now;
        }
        updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = Instant.now();
    }

    /**
     * Brings the tags to exactly `newTags` by removing only the ones that are gone and adding only the new ones.
     * (Clearing and re-adding would make Hibernate INSERT before it DELETEs and trip the unique key.)
     */
    public void replaceTags(List<String> newTags) {
        tags.removeIf(existing -> !newTags.contains(existing.getTag()));
        for (String tag : newTags) {
            if (tags.stream().noneMatch(existing -> existing.getTag().equals(tag))) {
                addTag(tag);
            }
        }
    }

    public void replaceFrameworks(List<String> newFrameworks) {
        frameworks.removeIf(existing -> !newFrameworks.contains(existing.getFramework()));
        for (String framework : newFrameworks) {
            if (frameworks.stream().noneMatch(existing -> existing.getFramework().equals(framework))) {
                addFramework(framework);
            }
        }
    }

    public void addTag(String tag) {
        tags.add(new ComponentTag(this, tag));
    }

    public void addFramework(String framework) {
        frameworks.add(new ComponentFramework(this, framework));
    }

    public ComponentCode addCode(String bundle) {
        ComponentCode code = new ComponentCode(this, bundle);
        codes.add(code);
        return code;
    }

    public Long getId() { return id; }
    public String getExternalId() { return externalId; }
    public void setExternalId(String externalId) { this.externalId = externalId; }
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
    public boolean isFeatured() { return featured; }
    public void setFeatured(boolean featured) { this.featured = featured; }
    public int getPopularity() { return popularity; }
    public void setPopularity(int popularity) { this.popularity = popularity; }
    public ComponentStatus getStatus() { return status; }
    public void setStatus(ComponentStatus status) { this.status = status; }
    public String getCurrentVersion() { return currentVersion; }
    public void setCurrentVersion(String currentVersion) { this.currentVersion = currentVersion; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public List<ComponentTag> getTags() { return tags; }
    public List<ComponentFramework> getFrameworks() { return frameworks; }
    public List<ComponentCode> getCodes() { return codes; }
}
