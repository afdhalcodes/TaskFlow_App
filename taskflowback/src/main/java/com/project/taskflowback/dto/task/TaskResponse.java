package com.project.taskflowback.dto.task;

import com.project.taskflowback.model.NodeType;
import com.project.taskflowback.model.TaskPriority;
import com.project.taskflowback.model.TaskStatus;

import java.time.LocalDateTime;

public record TaskResponse(

        Long id,

        Long parentNodeId,
        NodeType parentType,

        Long clientId,
        String clientName,

        String title,
        String description,
        String assignmentComment,

        Long assignedToProfileId,
        String assignedToName,

        Long createdByUserId,
        String createdByUsername,
        String assignedByName,

        LocalDateTime startAt,
        LocalDateTime dueAt,
        TaskPriority priority,
        TaskStatus status,
        boolean locked,
        boolean overdue,
        LocalDateTime completedAt,

        LocalDateTime createdAt,
        LocalDateTime updatedAt

) {
}