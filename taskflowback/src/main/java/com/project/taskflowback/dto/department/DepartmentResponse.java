package com.project.taskflowback.dto.department;

import java.time.LocalDateTime;

public record DepartmentResponse(

        Long id,
        String departmentName,
        String description,
        Long departmentHeadId,
        String departmentHeadName,
        boolean active,
        LocalDateTime createdAt,
        LocalDateTime updatedAt

) {
}
