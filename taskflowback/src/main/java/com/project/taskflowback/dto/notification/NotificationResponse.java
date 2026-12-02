package com.project.taskflowback.dto.notification;

import com.project.taskflowback.model.NotificationType;

import java.time.LocalDateTime;

public record NotificationResponse(
        Long id,
        NotificationType type,
        String title,
        String message,
        String referenceType,
        Long referenceId,
        boolean actionRequired,
        boolean actionTaken,
        boolean read,
        String actorName,
        LocalDateTime createdAt
) {
}