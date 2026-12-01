package com.project.taskflowback.dto.project;

import com.project.taskflowback.model.NodeType;
import com.project.taskflowback.model.ProjectStatus;

import java.time.LocalDate;
import java.time.LocalDateTime;

public record ProjectResponse(

        Long id,

        Long parentNodeId,
        NodeType parentType,

        Long clientId,
        String clientName,

        String name,
        String description,
        ProjectStatus status,
        LocalDate startDate,
        LocalDate endDate,

        Long managerProfileId,
        String managerName,

        Long createdByUserId,
        String createdByUsername,

        LocalDateTime createdAt,
        LocalDateTime updatedAt

) {
}
