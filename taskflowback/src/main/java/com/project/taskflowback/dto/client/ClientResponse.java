package com.project.taskflowback.dto.client;

import java.time.LocalDate;
import java.time.LocalDateTime;

public record ClientResponse(

        Long id,
        String clientName,
        String contactPerson,
        String email,
        String phone,
        String address,
        String description,
        LocalDate deadlineDate,

        Long managerProfileId,
        String managerName,

        Long createdByUserId,
        String createdByUsername,

        boolean active,

        LocalDateTime createdAt,
        LocalDateTime updatedAt

) {
}