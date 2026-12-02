package com.project.taskflowback.dto.notification;

public record NotificationCountResponse(
        long unreadCount,
        long actionRequiredCount
) {
}