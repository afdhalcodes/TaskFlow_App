package com.project.taskflowback.dto.task;

import com.project.taskflowback.model.TaskPriority;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDateTime;

public record TaskCreateRequest(

        // Client, Campaign, Project, or Deliverable node ID
        @NotNull(message = "Parent node ID is required")
        Long parentNodeId,

        @NotBlank(message = "Task title is required")
        @Size(max = 255, message = "Task title cannot exceed 255 characters")
        String title,

        @Size(max = 10000, message = "Description cannot exceed 10000 characters")
        String description,

        @NotNull(message = "Assignee profile ID is required")
        Long assignedToId,

        LocalDateTime startAt,

        LocalDateTime dueAt,

        TaskPriority priority

) {
}