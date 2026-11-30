package com.project.taskflowback.dto.client;

import jakarta.validation.constraints.NotNull;

public record ClientManagerAssignmentRequest(

        @NotNull(message = "Manager profile ID is required")
        Long managerProfileId

) {
}