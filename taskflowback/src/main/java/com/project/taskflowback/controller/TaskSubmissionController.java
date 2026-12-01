package com.project.taskflowback.controller;

import com.project.taskflowback.dto.submission.TaskSubmissionCreateRequest;
import com.project.taskflowback.dto.submission.TaskSubmissionResponse;
import com.project.taskflowback.dto.submission.TaskSubmissionReviewRequest;
import com.project.taskflowback.service.TaskSubmissionService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/tasks/{taskId}/submissions")
public class TaskSubmissionController {

    private final TaskSubmissionService submissionService;

    public TaskSubmissionController(TaskSubmissionService submissionService) {
        this.submissionService = submissionService;
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TEAM_LEAD', 'EMPLOYEE')")
    public ResponseEntity<TaskSubmissionResponse> submitWork(
            @PathVariable Long taskId,
            @Valid @RequestBody TaskSubmissionCreateRequest request,
            Authentication authentication
    ) {
        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(submissionService.submitTaskWork(taskId, request, authentication));
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TEAM_LEAD', 'EMPLOYEE')")
    public ResponseEntity<List<TaskSubmissionResponse>> getTaskSubmissions(
            @PathVariable Long taskId,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                submissionService.getTaskSubmissions(taskId, authentication)
        );
    }

    @GetMapping("/{submissionId}")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TEAM_LEAD', 'EMPLOYEE')")
    public ResponseEntity<TaskSubmissionResponse> getSubmissionById(
            @PathVariable Long taskId,
            @PathVariable Long submissionId,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                submissionService.getSubmissionById(taskId, submissionId, authentication)
        );
    }

    @PatchMapping("/{submissionId}/review")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TEAM_LEAD')")
    public ResponseEntity<TaskSubmissionResponse> reviewSubmission(
            @PathVariable Long taskId,
            @PathVariable Long submissionId,
            @Valid @RequestBody TaskSubmissionReviewRequest request,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                submissionService.reviewSubmission(taskId, submissionId, request, authentication)
        );
    }
}