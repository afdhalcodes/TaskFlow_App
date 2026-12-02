package com.project.taskflowback.controller;

import com.project.taskflowback.dto.campaign.*;
import com.project.taskflowback.service.CampaignService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/campaigns")
public class CampaignController {

    private final CampaignService campaignService;

    public CampaignController(CampaignService campaignService) {
        this.campaignService = campaignService;
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER')")
    public ResponseEntity<CampaignResponse> createCampaign(
            @Valid @RequestBody CampaignCreateRequest request,
            Authentication authentication
    ) {
        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(campaignService.createCampaign(request, authentication));
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TEAM_LEAD', 'EMPLOYEE')")
    public ResponseEntity<List<CampaignResponse>> getCampaigns(
            @RequestParam(required = false) Long clientId,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                campaignService.getCampaigns(clientId, authentication)
        );
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TEAM_LEAD', 'EMPLOYEE')")
    public ResponseEntity<CampaignResponse> getCampaignById(
            @PathVariable Long id,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                campaignService.getCampaignById(id, authentication)
        );
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER')")
    public ResponseEntity<CampaignResponse> updateCampaign(
            @PathVariable Long id,
            @Valid @RequestBody CampaignUpdateRequest request,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                campaignService.updateCampaign(id, request, authentication)
        );
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TEAM_LEAD')")
    public ResponseEntity<CampaignResponse> updateCampaignStatus(
            @PathVariable Long id,
            @Valid @RequestBody CampaignStatusRequest request,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                campaignService.updateCampaignStatus(id, request, authentication)
        );
    }

    @PatchMapping("/{id}/manager")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER')")
    public ResponseEntity<CampaignResponse> reassignCampaignManager(
            @PathVariable Long id,
            @Valid @RequestBody CampaignManagerAssignmentRequest request,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                campaignService.reassignCampaignManager(id, request, authentication)
        );
    }
}