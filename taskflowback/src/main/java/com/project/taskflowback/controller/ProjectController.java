package com.project.taskflowback.controller;

import com.project.taskflowback.dto.project.ProjectCreateRequest;
import com.project.taskflowback.dto.project.ProjectManagerAssignmentRequest;
import com.project.taskflowback.dto.project.ProjectResponse;
import com.project.taskflowback.dto.project.ProjectStatusRequest;
import com.project.taskflowback.dto.project.ProjectUpdateRequest;
import com.project.taskflowback.service.ProjectService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/projects")
public class ProjectController {

    private final ProjectService projectService;

    public ProjectController(ProjectService projectService) {
        this.projectService = projectService;
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TEAM_LEAD')")
    public ResponseEntity<ProjectResponse> createProject(
            @Valid @RequestBody ProjectCreateRequest request,
            Authentication authentication
    ) {
        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(projectService.createProject(request, authentication));
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TEAM_LEAD', 'EMPLOYEE')")
    public ResponseEntity<List<ProjectResponse>> getProjects(
            @RequestParam(required = false) Long clientId,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                projectService.getProjects(clientId, authentication)
        );
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TEAM_LEAD', 'EMPLOYEE')")
    public ResponseEntity<ProjectResponse> getProjectById(
            @PathVariable Long id,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                projectService.getProjectById(id, authentication)
        );
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TEAM_LEAD')")
    public ResponseEntity<ProjectResponse> updateProject(
            @PathVariable Long id,
            @Valid @RequestBody ProjectUpdateRequest request,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                projectService.updateProject(id, request, authentication)
        );
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TEAM_LEAD')")
    public ResponseEntity<ProjectResponse> updateProjectStatus(
            @PathVariable Long id,
            @Valid @RequestBody ProjectStatusRequest request,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                projectService.updateProjectStatus(id, request, authentication)
        );
    }

    @PatchMapping("/{id}/manager")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TEAM_LEAD')")
    public ResponseEntity<ProjectResponse> reassignProjectManager(
            @PathVariable Long id,
            @Valid @RequestBody ProjectManagerAssignmentRequest request,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                projectService.reassignProjectManager(id, request, authentication)
        );
    }
}