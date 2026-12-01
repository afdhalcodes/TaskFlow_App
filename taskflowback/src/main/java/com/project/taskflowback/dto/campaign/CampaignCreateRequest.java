package com.project.taskflowback.dto.campaign;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public record CampaignCreateRequest(

        @NotNull(message = "Client ID is required")
        Long clientId,

        @NotBlank(message = "Campaign name is required")
        @Size(max = 255, message = "Campaign name cannot exceed 255 characters")
        String name,

        @Size(max = 5000, message = "Description cannot exceed 5000 characters")
        String description,

        LocalDate startDate,

        LocalDate endDate,

        @NotNull(message = "Campaign manager is required")
        Long managerId

) {
}