package com.project.taskflowback.dto.profile;

import com.project.taskflowback.model.ProfileChangeStatus;

import java.time.LocalDateTime;

public record ProfileChangeResponse(
        Long id,
        Long employeeId,
        String employeeCode,
        String currentFullName,
        String currentEmail,
        String currentPhone,
        String currentDesignation,
        String requestedFullName,
        String requestedEmail,
        String requestedPhone,
        String requestedDesignation,
        String reason,
        ProfileChangeStatus status,
        String reviewedByName,
        String reviewComment,
        LocalDateTime createdAt,
        LocalDateTime reviewedAt
) {
}