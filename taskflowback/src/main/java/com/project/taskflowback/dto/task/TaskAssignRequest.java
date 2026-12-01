package com.project.taskflowback.dto.task;

import jakarta.validation.constraints.NotNull;

public record TaskAssignRequest(

        @NotNull(message = "Assignee profile ID is required")
        Long assignedToId

) {
}