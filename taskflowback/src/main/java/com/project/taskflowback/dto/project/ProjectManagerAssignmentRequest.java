package com.project.taskflowback.dto.project;

import jakarta.validation.constraints.NotNull;

public record ProjectManagerAssignmentRequest(

        // Employee profile of the Manager or Team Lead who will run the project.
        @NotNull(message = "Project manager profile ID is required")
        Long managerProfileId

) {
}
