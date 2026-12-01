package com.project.taskflowback.controller;

import com.project.taskflowback.dto.deliverable.*;
import com.project.taskflowback.service.DeliverableService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/deliverables")
public class DeliverableController {

    private final DeliverableService deliverableService;

    public DeliverableController(DeliverableService deliverableService) {
        this.deliverableService = deliverableService;
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TEAM_LEAD')")
    public ResponseEntity<DeliverableResponse> createDeliverable(
            @Valid @RequestBody DeliverableCreateRequest request,
            Authentication authentication
    ) {
        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(deliverableService.createDeliverable(request, authentication));
    }

    // Optional filters: /api/deliverables?parentNodeId=3 or /api/deliverables?clientId=1
    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TEAM_LEAD')")
    public ResponseEntity<List<DeliverableResponse>> getDeliverables(
            @RequestParam(required = false) Long parentNodeId,
            @RequestParam(required = false) Long clientId,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                deliverableService.getDeliverables(parentNodeId, clientId, authentication)
        );
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TEAM_LEAD')")
    public ResponseEntity<DeliverableResponse> getDeliverableById(
            @PathVariable Long id,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                deliverableService.getDeliverableById(id, authentication)
        );
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TEAM_LEAD')")
    public ResponseEntity<DeliverableResponse> updateDeliverable(
            @PathVariable Long id,
            @Valid @RequestBody DeliverableUpdateRequest request,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                deliverableService.updateDeliverable(id, request, authentication)
        );
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TEAM_LEAD')")
    public ResponseEntity<DeliverableResponse> updateDeliverableStatus(
            @PathVariable Long id,
            @Valid @RequestBody DeliverableStatusRequest request,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                deliverableService.updateDeliverableStatus(id, request, authentication)
        );
    }

    @PatchMapping("/{id}/manager")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TEAM_LEAD')")
    public ResponseEntity<DeliverableResponse> reassignDeliverableManager(
            @PathVariable Long id,
            @Valid @RequestBody DeliverableManagerAssignmentRequest request,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                deliverableService.reassignDeliverableManager(id, request, authentication)
        );
    }
}