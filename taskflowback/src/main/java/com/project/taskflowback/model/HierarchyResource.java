package com.project.taskflowback.model;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.LocalDateTime;

@Entity
@Table(
        name = "hierarchy_resources",
        indexes = {
                @Index(name = "idx_hr_node", columnList = "node_id"),
                @Index(name = "idx_hr_uploaded_by", columnList = "uploaded_by_id")
        }
)
public class HierarchyResource {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "node_id", nullable = false)
    private HierarchyNode node;

    @Column(name = "resource_name", nullable = false, length = 255)
    private String resourceName;

    @Column(name = "resource_url", nullable = false, length = 1000)
    private String resourceUrl;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "resource_type", nullable = false, length = 30)
    private ResourceType resourceType;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "resource_category", nullable = false, length = 30)
    private ResourceCategory resourceCategory;

    @Column(columnDefinition = "TEXT")
    private String description;

    // Scheduled release/expiry window (from PDF requirements; null = unrestricted)
    @Column(name = "release_at")
    private LocalDateTime releaseAt;

    @Column(name = "expiry_at")
    private LocalDateTime expiryAt;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "uploaded_by_id", nullable = false)
    private EmployeeProfile uploadedBy;

    @Column(name = "uploaded_at", nullable = false, updatable = false)
    private LocalDateTime uploadedAt;

    public HierarchyResource() {
    }

    @PrePersist
    protected void onCreate() {
        this.uploadedAt = LocalDateTime.now();
    }

    public boolean isReleased(LocalDateTime now) {
        return releaseAt == null || !now.isBefore(releaseAt);
    }

    public boolean isExpired(LocalDateTime now) {
        return expiryAt != null && now.isAfter(expiryAt);
    }

    public boolean isWithinAccessWindow(LocalDateTime now) {
        return isReleased(now) && !isExpired(now);
    }

    public Long getId() { return id; }

    public HierarchyNode getNode() { return node; }
    public void setNode(HierarchyNode node) { this.node = node; }

    public String getResourceName() { return resourceName; }
    public void setResourceName(String resourceName) { this.resourceName = resourceName; }

    public String getResourceUrl() { return resourceUrl; }
    public void setResourceUrl(String resourceUrl) { this.resourceUrl = resourceUrl; }

    public ResourceType getResourceType() { return resourceType; }
    public void setResourceType(ResourceType resourceType) { this.resourceType = resourceType; }

    public ResourceCategory getResourceCategory() { return resourceCategory; }
    public void setResourceCategory(ResourceCategory resourceCategory) { this.resourceCategory = resourceCategory; }

    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }

    public LocalDateTime getReleaseAt() { return releaseAt; }
    public void setReleaseAt(LocalDateTime releaseAt) { this.releaseAt = releaseAt; }

    public LocalDateTime getExpiryAt() { return expiryAt; }
    public void setExpiryAt(LocalDateTime expiryAt) { this.expiryAt = expiryAt; }

    public EmployeeProfile getUploadedBy() { return uploadedBy; }
    public void setUploadedBy(EmployeeProfile uploadedBy) { this.uploadedBy = uploadedBy; }

    public LocalDateTime getUploadedAt() { return uploadedAt; }
}