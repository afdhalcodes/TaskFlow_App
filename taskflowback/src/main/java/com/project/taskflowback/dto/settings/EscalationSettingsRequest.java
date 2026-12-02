package com.project.taskflowback.dto.settings;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

public record EscalationSettingsRequest(

        @Min(value = 1, message = "High threshold must be at least 1%")
        @Max(value = 98, message = "High threshold cannot exceed 98%")
        int highThresholdPercent,

        @Min(value = 2, message = "Urgent threshold must be at least 2%")
        @Max(value = 99, message = "Urgent threshold cannot exceed 99%")
        int urgentThresholdPercent

) {
}