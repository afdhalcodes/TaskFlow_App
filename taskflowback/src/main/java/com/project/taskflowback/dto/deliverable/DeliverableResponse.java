package com.project.taskflowback.dto.deliverable;

import com.project.taskflowback.model.DeliverableStatus;
import com.project.taskflowback.model.NodeType;

import java.time.LocalDate;
import java.time.LocalDateTime;

public record DeliverableResponse(

        Long id,

        Long parentNodeId,
        NodeType parentType,

        Long clientId,
        String clientName,

        String name,
        String description,
        DeliverableStatus status,
        LocalDate startDate,
        LocalDate dueDate,

        Long managerProfileId,
        String managerName,

        Long createdByUserId,
        String createdByUsername,

        LocalDateTime createdAt,
        LocalDateTime updatedAt

) {
}