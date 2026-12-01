package com.project.taskflowback.dto.campaign;

import com.project.taskflowback.model.CampaignStatus;

import java.time.LocalDate;
import java.time.LocalDateTime;

public record CampaignResponse(

        Long id,

        Long clientId,
        String clientName,

        String name,
        String description,
        CampaignStatus status,
        LocalDate startDate,
        LocalDate endDate,

        Long managerProfileId,
        String managerName,

        Long createdByUserId,
        String createdByUsername,

        LocalDateTime createdAt,
        LocalDateTime updatedAt

) {
}