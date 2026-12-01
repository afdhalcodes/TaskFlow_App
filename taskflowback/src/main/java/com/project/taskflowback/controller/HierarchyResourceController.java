package com.project.taskflowback.controller;

import com.project.taskflowback.dto.resource.*;
import com.project.taskflowback.model.ResourcePermission;
import com.project.taskflowback.service.HierarchyResourceService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api")
public class HierarchyResourceController {

    private final HierarchyResourceService resourceService;

    public HierarchyResourceController(HierarchyResourceService resourceService) {
        this.resourceService = resourceService;
    }

    @PostMapping("/nodes/{nodeId}/resources")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TEAM_LEAD')")
    public ResponseEntity<HierarchyResourceResponse> addResource(
            @PathVariable Long nodeId,
            @Valid @RequestBody HierarchyResourceRequest request,
            Authentication authentication
    ) {
        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(resourceService.addResource(nodeId, request, authentication));
    }

    @GetMapping("/nodes/{nodeId}/resources")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TEAM_LEAD', 'EMPLOYEE')")
    public ResponseEntity<List<HierarchyResourceResponse>> getResourcesForNode(
            @PathVariable Long nodeId,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                resourceService.getResourcesForNode(nodeId, authentication)
        );
    }

    @GetMapping("/resources/{resourceId}/access")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TEAM_LEAD', 'EMPLOYEE')")
    public ResponseEntity<ResourceAccessLinkResponse> getResourceAccessLink(
            @PathVariable Long resourceId,
            @RequestParam(defaultValue = "VIEW") ResourcePermission permission,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                resourceService.getResourceAccessLink(resourceId, permission, authentication)
        );
    }

    @PutMapping("/resources/{resourceId}")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TEAM_LEAD', 'EMPLOYEE')")
    public ResponseEntity<HierarchyResourceResponse> updateResource(
            @PathVariable Long resourceId,
            @Valid @RequestBody HierarchyResourceRequest request,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                resourceService.updateResource(resourceId, request, authentication)
        );
    }

    @DeleteMapping("/resources/{resourceId}")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TEAM_LEAD')")
    public ResponseEntity<Void> deleteResource(
            @PathVariable Long resourceId,
            Authentication authentication
    ) {
        resourceService.deleteResource(resourceId, authentication);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/resources/{resourceId}/permissions")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TEAM_LEAD')")
    public ResponseEntity<ResourceAccessResponse> grantOrUpdatePermission(
            @PathVariable Long resourceId,
            @Valid @RequestBody ResourceAccessGrantRequest request,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                resourceService.grantOrUpdatePermission(resourceId, request, authentication)
        );
    }

    @GetMapping("/resources/{resourceId}/permissions")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TEAM_LEAD')")
    public ResponseEntity<List<ResourceAccessResponse>> getResourcePermissions(
            @PathVariable Long resourceId,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                resourceService.getResourcePermissions(resourceId, authentication)
        );
    }

    @DeleteMapping("/resources/{resourceId}/permissions/{employeeId}")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TEAM_LEAD')")
    public ResponseEntity<Void> removePermission(
            @PathVariable Long resourceId,
            @PathVariable Long employeeId,
            Authentication authentication
    ) {
        resourceService.removePermission(resourceId, employeeId, authentication);
        return ResponseEntity.noContent().build();
    }
}