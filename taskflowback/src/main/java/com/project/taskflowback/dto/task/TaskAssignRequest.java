package com.project.taskflowback.dto.task;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDateTime;

public record TaskAssignRequest(

        @NotNull(message = "Assignee profile ID is required")
        Long assignedToId,

        @Size(max = 1000, message = "Comment cannot exceed 1000 characters")
        String comment,

        LocalDateTime newDueAt

) {
}