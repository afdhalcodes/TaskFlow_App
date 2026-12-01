package com.project.taskflowback.dto.deliverable;

import jakarta.validation.constraints.NotNull;

public record DeliverableManagerAssignmentRequest(

        @NotNull(message = "Deliverable manager profile ID is required")
        Long managerProfileId

) {
}