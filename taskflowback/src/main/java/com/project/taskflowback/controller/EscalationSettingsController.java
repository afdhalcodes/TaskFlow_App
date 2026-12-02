package com.project.taskflowback.controller;

import com.project.taskflowback.dto.settings.EscalationSettingsRequest;
import com.project.taskflowback.dto.settings.EscalationSettingsResponse;
import com.project.taskflowback.service.EscalationSettingsService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/settings/escalation")
public class EscalationSettingsController {

    private final EscalationSettingsService settingsService;

    public EscalationSettingsController(EscalationSettingsService settingsService) {
        this.settingsService = settingsService;
    }

    @GetMapping
    public ResponseEntity<EscalationSettingsResponse> getEscalationSettings() {
        return ResponseEntity.ok(settingsService.getSettings());
    }

    @PutMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<EscalationSettingsResponse> updateEscalationSettings(
            @Valid @RequestBody EscalationSettingsRequest request
    ) {
        return ResponseEntity.ok(settingsService.updateSettings(request));
    }
}