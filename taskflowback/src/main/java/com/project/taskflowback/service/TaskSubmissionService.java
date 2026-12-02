package com.project.taskflowback.service;

import com.project.taskflowback.dto.submission.*;
import com.project.taskflowback.exception.ResourceNotFoundException;
import com.project.taskflowback.model.*;
import com.project.taskflowback.repository.TaskRepository;
import com.project.taskflowback.repository.TaskSubmissionRepository;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Service
public class TaskSubmissionService {

    private final TaskSubmissionRepository submissionRepository;
    private final TaskRepository taskRepository;
    private final TaskService taskService;
    private final HierarchyAccessService accessService;
    private final NotificationService notificationService;

    public TaskSubmissionService(
            TaskSubmissionRepository submissionRepository,
            TaskRepository taskRepository,
            TaskService taskService,
            HierarchyAccessService accessService,
            NotificationService notificationService
    ) {
        this.submissionRepository = submissionRepository;
        this.taskRepository = taskRepository;
        this.taskService = taskService;
        this.accessService = accessService;
        this.notificationService = notificationService;
    }

    @Transactional
    public TaskSubmissionResponse submitTaskWork(
            Long taskId,
            TaskSubmissionCreateRequest request,
            Authentication authentication
    ) {
        Task task = taskService.findTaskById(taskId);
        EmployeeProfile submitter = accessService.getCurrentProfile(authentication);
        LocalDateTime now = LocalDateTime.now();

        if (!task.getAssignedTo().getId().equals(submitter.getId())) {
            throw new AccessDeniedException(
                    "Only the employee assigned to this task can submit work"
            );
        }

        if (task.getStartAt() != null && now.isBefore(task.getStartAt())) {
            throw new AccessDeniedException(
                    "This task is locked until " + task.getStartAt()
            );
        }

        if (task.getStatus() == TaskStatus.IN_REVIEW) {
            throw new IllegalArgumentException(
                    "A submission is already pending review for this task"
            );
        }
        if (task.getStatus() == TaskStatus.COMPLETED || task.getStatus() == TaskStatus.CANCELLED) {
            throw new IllegalArgumentException(
                    "Cannot submit work for a completed or cancelled task"
            );
        }

        int nextNumber = submissionRepository.findMaxSubmissionNumberByTaskId(taskId) + 1;

        TaskSubmission submission = new TaskSubmission();
        submission.setTask(task);
        submission.setSubmittedBy(submitter);
        submission.setSubmissionNumber(nextNumber);
        submission.setSubmissionNote(accessService.trimOrNull(request.submissionNote()));
        submission.setReviewStatus(ReviewStatus.PENDING);

        for (SubmissionResourceItemRequest item : request.resources()) {
            TaskSubmissionResource resource = new TaskSubmissionResource();
            resource.setResourceName(item.resourceName().trim());
            resource.setResourceUrl(item.resourceUrl().trim());
            resource.setResourceType(item.resourceType());
            submission.addResource(resource);
        }

        task.setStatus(TaskStatus.IN_REVIEW);
        task.setOverdueEscalated(false);
        taskRepository.save(task);

        TaskSubmission saved = submissionRepository.save(submission);
        notificationService.resolveActionNotifications(
                "TASK",
                task.getId(),
                NotificationType.TASK_OVERDUE_ESCALATION
        );
        notificationService.notifyTaskSubmitted(task, submitter);

        return mapToResponse(saved);
    }

    @Transactional(readOnly = true)
    public List<TaskSubmissionResponse> getTaskSubmissions(
            Long taskId,
            Authentication authentication
    ) {
        Task task = taskService.findTaskById(taskId);
        assertCanViewSubmissions(task, authentication);

        return submissionRepository.findAllByTaskIdWithDetails(taskId).stream()
                .map(this::mapToResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public TaskSubmissionResponse getSubmissionById(
            Long taskId,
            Long submissionId,
            Authentication authentication
    ) {
        Task task = taskService.findTaskById(taskId);
        assertCanViewSubmissions(task, authentication);

        TaskSubmission submission = submissionRepository
                .findByIdAndTaskIdWithDetails(submissionId, taskId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Submission not found with ID: " + submissionId
                ));

        return mapToResponse(submission);
    }

    @Transactional
    public TaskSubmissionResponse reviewSubmission(
            Long taskId,
            Long submissionId,
            TaskSubmissionReviewRequest request,
            Authentication authentication
    ) {
        Task task = taskService.findTaskById(taskId);
        assertCanReviewTask(task, authentication);

        TaskSubmission submission = submissionRepository
                .findByIdAndTaskIdWithDetails(submissionId, taskId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Submission not found with ID: " + submissionId
                ));

        if (submission.getReviewStatus() != ReviewStatus.PENDING) {
            throw new IllegalArgumentException(
                    "Only PENDING submissions can be reviewed"
            );
        }

        if (request.reviewStatus() == ReviewStatus.PENDING) {
            throw new IllegalArgumentException(
                    "Review decision must be APPROVED or REVISION_REQUIRED"
            );
        }

        String comment = accessService.trimOrNull(request.reviewComment());
        if (request.reviewStatus() == ReviewStatus.REVISION_REQUIRED && comment == null) {
            throw new IllegalArgumentException(
                    "Review comment is required when requesting revisions"
            );
        }

        EmployeeProfile reviewer = accessService.getCurrentProfile(authentication);
        LocalDateTime now = LocalDateTime.now();

        submission.setReviewStatus(request.reviewStatus());
        submission.setReviewComment(comment);
        submission.setReviewedBy(reviewer);
        submission.setReviewedAt(now);

        if (request.reviewStatus() == ReviewStatus.APPROVED) {
            task.setStatus(TaskStatus.COMPLETED);
            task.setCompletedAt(now);
            task.setOverdueEscalated(false);
        } else {
            task.setStatus(TaskStatus.REVISION_REQUIRED);
            task.setCompletedAt(null);
        }
        taskRepository.save(task);

        TaskSubmission saved = submissionRepository.save(submission);
        notificationService.notifyTaskReviewed(task, request.reviewStatus(), comment, reviewer);

        return mapToResponse(saved);
    }

    private void assertCanReviewTask(Task task, Authentication authentication) {
        if (accessService.isAdmin(authentication)) {
            return;
        }
        Long currentUserId = accessService.getPrincipal(authentication).getId();
        Long profileId = accessService.getCurrentProfile(authentication).getId();
        boolean allowed = task.getCreatedBy().getId().equals(currentUserId)
                || accessService.isSubordinate(task.getAssignedTo(), profileId)
                || accessService.canManageBranch(task.getNode().getParent(), profileId);

        if (!allowed) {
            throw new AccessDeniedException(
                    "You do not have permission to review submissions for this task"
            );
        }
    }

    private void assertCanViewSubmissions(Task task, Authentication authentication) {
        if (accessService.isAdmin(authentication)) {
            return;
        }
        Long currentUserId = accessService.getPrincipal(authentication).getId();
        Long profileId = accessService.getCurrentProfile(authentication).getId();
        boolean isAssignee = task.getAssignedTo().getId().equals(profileId);
        if (!isAssignee
                && !task.getCreatedBy().getId().equals(currentUserId)
                && !accessService.isSubordinate(task.getAssignedTo(), profileId)
                && !accessService.canManageBranch(task.getNode().getParent(), profileId)) {
            throw new AccessDeniedException(
                    "You do not have permission to view submissions for this task"
            );
        }
    }

    private TaskSubmissionResponse mapToResponse(TaskSubmission s) {
        List<SubmissionResourceResponse> items = s.getResources().stream()
                .map(r -> new SubmissionResourceResponse(
                        r.getId(),
                        r.getResourceName(),
                        r.getResourceUrl(),
                        r.getResourceType()
                ))
                .toList();

        EmployeeProfile reviewer = s.getReviewedBy();

        return new TaskSubmissionResponse(
                s.getId(),
                s.getTask().getId(),
                s.getTask().getTitle(),
                s.getSubmittedBy().getId(),
                s.getSubmittedBy().getFullName(),
                s.getSubmissionNumber(),
                s.getSubmissionNote(),
                s.getReviewStatus(),
                s.getReviewComment(),
                reviewer == null ? null : reviewer.getId(),
                reviewer == null ? null : reviewer.getFullName(),
                s.getSubmittedAt(),
                s.getReviewedAt(),
                items
        );
    }
}