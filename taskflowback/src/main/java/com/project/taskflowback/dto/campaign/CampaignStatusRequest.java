package com.project.taskflowback.dto.campaign;

import com.project.taskflowback.model.CampaignStatus;
import jakarta.validation.constraints.NotNull;

public record CampaignStatusRequest(

        @NotNull(message = "Campaign status is required")
        CampaignStatus status

) {
}