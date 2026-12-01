package com.project.taskflowback.model;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.LocalDateTime;

@Entity
@Table(
        name = "resource_access",
        uniqueConstraints = {
                @UniqueConstraint(
                        name = "uk_resource_employee",
                        columnNames = {"resource_id", "employee_id"}
                )
        },
        indexes = {
                @Index(name = "idx_ra_employee", columnList = "employee_id")
        }
)
public class ResourceAccess {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "resource_id", nullable = false)
    private HierarchyResource resource;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "employee_id", nullable = false)
    private EmployeeProfile employee;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(nullable = false, length = 20)
    private ResourcePermission permission;

    // True = explicit restriction that overrides inherited access from parent hierarchy nodes
    @Column(nullable = false)
    private boolean revoked = false;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "granted_by_id", nullable = false)
    private EmployeeProfile grantedBy;

    @Column(name = "granted_at", nullable = false)
    private LocalDateTime grantedAt;

    public ResourceAccess() {
    }

    @PrePersist
    protected void onCreate() {
        this.grantedAt = LocalDateTime.now();
    }

    @PreUpdate
    protected void onUpdate() {
        this.grantedAt = LocalDateTime.now();
    }

    public Long getId() { return id; }

    public HierarchyResource getResource() { return resource; }
    public void setResource(HierarchyResource resource) { this.resource = resource; }

    public EmployeeProfile getEmployee() { return employee; }
    public void setEmployee(EmployeeProfile employee) { this.employee = employee; }

    public ResourcePermission getPermission() { return permission; }
    public void setPermission(ResourcePermission permission) { this.permission = permission; }

    public boolean isRevoked() { return revoked; }
    public void setRevoked(boolean revoked) { this.revoked = revoked; }

    public EmployeeProfile getGrantedBy() { return grantedBy; }
    public void setGrantedBy(EmployeeProfile grantedBy) { this.grantedBy = grantedBy; }

    public LocalDateTime getGrantedAt() { return grantedAt; }
}