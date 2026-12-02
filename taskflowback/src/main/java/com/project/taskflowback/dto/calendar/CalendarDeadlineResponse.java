package com.project.taskflowback.dto.calendar;

import com.project.taskflowback.model.NodeType;
import com.project.taskflowback.model.TaskPriority;

import java.time.LocalDate;
import java.time.LocalDateTime;

public record CalendarDeadlineResponse(
        String key,
        Long id,
        NodeType type,
        Long clientId,
        String clientName,
        String title,
        String status,
        TaskPriority priority,
        LocalDate startDate,
        LocalDate deadlineDate,
        LocalDateTime deadlineAt,
        Long ownerProfileId,
        String ownerName,
        boolean overdue,
        boolean locked
) {
}