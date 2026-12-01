package com.project.taskflowback.dto.task;

import com.project.taskflowback.model.TaskPriority;
import jakarta.validation.constraints.NotNull;

public record TaskPriorityRequest(

        @NotNull(message = "Task priority is required")
        TaskPriority priority

) {
}