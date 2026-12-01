package com.project.taskflowback.dto.task;

import com.project.taskflowback.model.TaskStatus;
import jakarta.validation.constraints.NotNull;

public record TaskStatusRequest(

        @NotNull(message = "Task status is required")
        TaskStatus status

) {
}