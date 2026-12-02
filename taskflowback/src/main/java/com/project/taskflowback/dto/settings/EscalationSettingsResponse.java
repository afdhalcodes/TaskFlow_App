package com.project.taskflowback.dto.settings;

import java.time.LocalDateTime;

public record EscalationSettingsResponse(
        int highThresholdPercent,
        int urgentThresholdPercent,
        LocalDateTime updatedAt
) {
}