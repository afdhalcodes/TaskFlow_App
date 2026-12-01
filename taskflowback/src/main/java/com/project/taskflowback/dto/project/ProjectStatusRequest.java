package com.project.taskflowback.dto.project;

import com.project.taskflowback.model.ProjectStatus;
import jakarta.validation.constraints.NotNull;

public record ProjectStatusRequest(

        @NotNull(message = "Project status is required")
        ProjectStatus status

) {
}
