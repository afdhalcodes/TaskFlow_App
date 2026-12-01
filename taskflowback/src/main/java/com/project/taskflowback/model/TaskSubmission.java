package com.project.taskflowback.model;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(
        name = "task_submissions",
        uniqueConstraints = {
                @UniqueConstraint(
                        name = "uk_task_submission_number",
                        columnNames = {"task_id", "submission_number"}
                )
        },
        indexes = {
                @Index(name = "idx_ts_task", columnList = "task_id"),
                @Index(name = "idx_ts_status", columnList = "review_status")
        }
)
public class TaskSubmission {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "task_id", nullable = false)
    private Task task;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "submitted_by_id", nullable = false)
    private EmployeeProfile submittedBy;

    @Column(name = "submission_number", nullable = false)
    private Integer submissionNumber;

    @Column(name = "submission_note", columnDefinition = "TEXT")
    private String submissionNote;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "review_status", nullable = false, length = 30)
    private ReviewStatus reviewStatus = ReviewStatus.PENDING;

    @Column(name = "review_comment", columnDefinition = "TEXT")
    private String reviewComment;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "reviewed_by_id")
    private EmployeeProfile reviewedBy;

    @Column(name = "submitted_at", nullable = false, updatable = false)
    private LocalDateTime submittedAt;

    @Column(name = "reviewed_at")
    private LocalDateTime reviewedAt;

    @OneToMany(
            mappedBy = "submission",
            cascade = CascadeType.ALL,
            orphanRemoval = true
    )
    private List<TaskSubmissionResource> resources = new ArrayList<>();

    public TaskSubmission() {
    }

    @PrePersist
    protected void onCreate() {
        this.submittedAt = LocalDateTime.now();
    }

    public void addResource(TaskSubmissionResource resource) {
        resource.setSubmission(this);
        this.resources.add(resource);
    }

    public Long getId() { return id; }

    public Task getTask() { return task; }
    public void setTask(Task task) { this.task = task; }

    public EmployeeProfile getSubmittedBy() { return submittedBy; }
    public void setSubmittedBy(EmployeeProfile submittedBy) { this.submittedBy = submittedBy; }

    public Integer getSubmissionNumber() { return submissionNumber; }
    public void setSubmissionNumber(Integer submissionNumber) { this.submissionNumber = submissionNumber; }

    public String getSubmissionNote() { return submissionNote; }
    public void setSubmissionNote(String submissionNote) { this.submissionNote = submissionNote; }

    public ReviewStatus getReviewStatus() { return reviewStatus; }
    public void setReviewStatus(ReviewStatus reviewStatus) { this.reviewStatus = reviewStatus; }

    public String getReviewComment() { return reviewComment; }
    public void setReviewComment(String reviewComment) { this.reviewComment = reviewComment; }

    public EmployeeProfile getReviewedBy() { return reviewedBy; }
    public void setReviewedBy(EmployeeProfile reviewedBy) { this.reviewedBy = reviewedBy; }

    public LocalDateTime getSubmittedAt() { return submittedAt; }

    public LocalDateTime getReviewedAt() { return reviewedAt; }
    public void setReviewedAt(LocalDateTime reviewedAt) { this.reviewedAt = reviewedAt; }

    public List<TaskSubmissionResource> getResources() { return resources; }
    public void setResources(List<TaskSubmissionResource> resources) { this.resources = resources; }
}