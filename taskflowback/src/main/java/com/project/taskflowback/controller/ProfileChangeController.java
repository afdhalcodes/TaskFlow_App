package com.project.taskflowback.controller;

import com.project.taskflowback.dto.profile.*;
import com.project.taskflowback.service.ProfileChangeService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/profile-requests")
public class ProfileChangeController {

    private final ProfileChangeService profileChangeService;

    public ProfileChangeController(ProfileChangeService profileChangeService) {
        this.profileChangeService = profileChangeService;
    }

    @PostMapping
    public ResponseEntity<ProfileChangeResponse> submitProfileChange(
            @Valid @RequestBody ProfileChangeSubmitRequest request,
            Authentication authentication
    ) {
        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(profileChangeService.submitProfileChange(request, authentication));
    }

    @GetMapping("/my")
    public ResponseEntity<List<ProfileChangeResponse>> getMyRequests(
            Authentication authentication
    ) {
        return ResponseEntity.ok(profileChangeService.getMyRequests(authentication));
    }

    @GetMapping("/pending")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<ProfileChangeResponse>> getPendingRequests() {
        return ResponseEntity.ok(profileChangeService.getPendingRequests());
    }

    @PostMapping("/{id}/review")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ProfileChangeResponse> reviewRequest(
            @PathVariable Long id,
            @Valid @RequestBody ProfileChangeReviewRequest request,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                profileChangeService.reviewRequest(id, request, authentication)
        );
    }
}