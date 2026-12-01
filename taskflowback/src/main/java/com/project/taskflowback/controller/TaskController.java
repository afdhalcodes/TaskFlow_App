package com.project.taskflowback.controller;

import com.project.taskflowback.dto.task.*;
import com.project.taskflowback.model.TaskPriority;
import com.project.taskflowback.model.TaskStatus;
import com.project.taskflowback.service.TaskService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/tasks")
public class TaskController {

    private final TaskService taskService;

    public TaskController(TaskService taskService) {
        this.taskService = taskService;
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TEAM_LEAD')")
    public ResponseEntity<TaskResponse> createTask(
            @Valid @RequestBody TaskCreateRequest request,
            Authentication authentication
    ) {
        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(taskService.createTask(request, authentication));
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TEAM_LEAD', 'EMPLOYEE')")
    public ResponseEntity<List<TaskResponse>> getTasks(
            @RequestParam(required = false) Long parentNodeId,
            @RequestParam(required = false) Long clientId,
            @RequestParam(required = false) TaskStatus status,
            @RequestParam(required = false) TaskPriority priority,
            @RequestParam(defaultValue = "false") boolean overdueOnly,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                taskService.getTasks(parentNodeId, clientId, status, priority, overdueOnly, authentication)
        );
    }

    @GetMapping("/my")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TEAM_LEAD', 'EMPLOYEE')")
    public ResponseEntity<List<TaskResponse>> getMyTasks(
            @RequestParam(required = false) TaskStatus status,
            @RequestParam(required = false) TaskPriority priority,
            @RequestParam(defaultValue = "false") boolean overdueOnly,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                taskService.getMyTasks(status, priority, overdueOnly, authentication)
        );
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TEAM_LEAD', 'EMPLOYEE')")
    public ResponseEntity<TaskResponse> getTaskById(
            @PathVariable Long id,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                taskService.getTaskById(id, authentication)
        );
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TEAM_LEAD')")
    public ResponseEntity<TaskResponse> updateTask(
            @PathVariable Long id,
            @Valid @RequestBody TaskUpdateRequest request,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                taskService.updateTask(id, request, authentication)
        );
    }

    @PatchMapping("/{id}/start")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TEAM_LEAD', 'EMPLOYEE')")
    public ResponseEntity<TaskResponse> startTask(
            @PathVariable Long id,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                taskService.startTask(id, authentication)
        );
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TEAM_LEAD')")
    public ResponseEntity<TaskResponse> updateTaskStatus(
            @PathVariable Long id,
            @Valid @RequestBody TaskStatusRequest request,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                taskService.updateTaskStatus(id, request, authentication)
        );
    }

    @PatchMapping("/{id}/priority")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TEAM_LEAD')")
    public ResponseEntity<TaskResponse> updateTaskPriority(
            @PathVariable Long id,
            @Valid @RequestBody TaskPriorityRequest request,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                taskService.updateTaskPriority(id, request, authentication)
        );
    }

    @PatchMapping("/{id}/assign")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TEAM_LEAD')")
    public ResponseEntity<TaskResponse> reassignTask(
            @PathVariable Long id,
            @Valid @RequestBody TaskAssignRequest request,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                taskService.reassignTask(id, request, authentication)
        );
    }
}