package com.project.taskflowback.model;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(
        name = "task_submission_resources",
        indexes = {
                @Index(name = "idx_tsr_submission", columnList = "submission_id")
        }
)
public class TaskSubmissionResource {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "submission_id", nullable = false)
    private TaskSubmission submission;

    @Column(name = "resource_name", nullable = false, length = 255)
    private String resourceName;

    @Column(name = "resource_url", nullable = false, length = 1000)
    private String resourceUrl;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "resource_type", nullable = false, length = 30)
    private SubmissionResourceType resourceType;

    public TaskSubmissionResource() {
    }

    public Long getId() { return id; }

    public TaskSubmission getSubmission() { return submission; }
    public void setSubmission(TaskSubmission submission) { this.submission = submission; }

    public String getResourceName() { return resourceName; }
    public void setResourceName(String resourceName) { this.resourceName = resourceName; }

    public String getResourceUrl() { return resourceUrl; }
    public void setResourceUrl(String resourceUrl) { this.resourceUrl = resourceUrl; }

    public SubmissionResourceType getResourceType() { return resourceType; }
    public void setResourceType(SubmissionResourceType resourceType) { this.resourceType = resourceType; }
}