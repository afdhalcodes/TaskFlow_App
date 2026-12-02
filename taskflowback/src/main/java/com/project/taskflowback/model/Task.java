package com.project.taskflowback.model;

import com.project.taskflowback.model.security.User;
import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.LocalDateTime;

@Entity
@Table(
        name = "tasks",
        indexes = {
                @Index(name = "idx_task_assignee", columnList = "assigned_to_id"),
                @Index(name = "idx_task_status", columnList = "status"),
                @Index(name = "idx_task_due_at", columnList = "due_at"),
                @Index(name = "idx_task_priority", columnList = "priority")
        }
)
public class Task {

    @Id
    @Column(name = "node_id")
    private Long id;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @MapsId
    @JoinColumn(name = "node_id")
    private HierarchyNode node;

    @Column(nullable = false, length = 255)
    private String title;

    @Column(columnDefinition = "TEXT")
    private String description;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "assigned_to_id", nullable = false)
    private EmployeeProfile assignedTo;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "created_by_id", nullable = false)
    private User createdBy;

    @Column(name = "start_at")
    private LocalDateTime startAt;

    @Column(name = "due_at")
    private LocalDateTime dueAt;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(nullable = false, length = 20)
    private TaskPriority priority = TaskPriority.MEDIUM;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(nullable = false, length = 30)
    private TaskStatus status = TaskStatus.NOT_STARTED;

    @Column(name = "assignment_comment", length = 1000)
    private String assignmentComment;

    @Column(name = "overdue_escalated", nullable = false)
    private boolean overdueEscalated = false;

    @Column(name = "unlock_notified", nullable = false)
    private boolean unlockNotified = false;

    @Column(name = "completed_at")
    private LocalDateTime completedAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    public Task() {
    }

    @PrePersist
    protected void onCreate() {
        LocalDateTime now = LocalDateTime.now();
        this.createdAt = now;
        this.updatedAt = now;
    }

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = LocalDateTime.now();
    }

    public Long getId() { return id; }

    public HierarchyNode getNode() { return node; }
    public void setNode(HierarchyNode node) { this.node = node; }

    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }

    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }

    public EmployeeProfile getAssignedTo() { return assignedTo; }
    public void setAssignedTo(EmployeeProfile assignedTo) { this.assignedTo = assignedTo; }

    public User getCreatedBy() { return createdBy; }
    public void setCreatedBy(User createdBy) { this.createdBy = createdBy; }

    public LocalDateTime getStartAt() { return startAt; }
    public void setStartAt(LocalDateTime startAt) { this.startAt = startAt; }

    public LocalDateTime getDueAt() { return dueAt; }
    public void setDueAt(LocalDateTime dueAt) { this.dueAt = dueAt; }

    public TaskPriority getPriority() { return priority; }
    public void setPriority(TaskPriority priority) { this.priority = priority; }

    public TaskStatus getStatus() { return status; }
    public void setStatus(TaskStatus status) { this.status = status; }

    public String getAssignmentComment() { return assignmentComment; }
    public void setAssignmentComment(String assignmentComment) { this.assignmentComment = assignmentComment; }

    public boolean isOverdueEscalated() { return overdueEscalated; }
    public void setOverdueEscalated(boolean overdueEscalated) { this.overdueEscalated = overdueEscalated; }

    public boolean isUnlockNotified() { return unlockNotified; }
    public void setUnlockNotified(boolean unlockNotified) { this.unlockNotified = unlockNotified; }

    public LocalDateTime getCompletedAt() { return completedAt; }
    public void setCompletedAt(LocalDateTime completedAt) { this.completedAt = completedAt; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
}