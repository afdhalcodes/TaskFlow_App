package com.project.taskflowback.dto.campaign;

import jakarta.validation.constraints.NotNull;

public record CampaignManagerAssignmentRequest(

        @NotNull(message = "Campaign manager profile ID is required")
        Long managerProfileId

) {
}