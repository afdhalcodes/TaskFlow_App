package com.project.taskflowback.dto.project;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public record ProjectCreateRequest(

        // A client id, or a campaign node id once campaigns exist.
        @NotNull(message = "Parent is required")
        Long parentNodeId,

        @NotBlank(message = "Project name is required")
        @Size(max = 255, message = "Project name cannot exceed 255 characters")
        String name,

        @Size(max = 5000, message = "Description cannot exceed 5000 characters")
        String description,

        LocalDate startDate,

        LocalDate endDate,

        @NotNull(message = "Project manager is required")
        Long managerId

) {
}
