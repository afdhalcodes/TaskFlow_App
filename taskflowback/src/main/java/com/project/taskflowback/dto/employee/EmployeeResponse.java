package com.project.taskflowback.dto.employee;

import com.project.taskflowback.model.security.RoleName;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Set;

public record EmployeeResponse(

        Long employeeId,
        Long userId,

        String username,
        String email,

        String employeeCode,
        String fullName,
        String phone,
        String designation,

        LocalDate joiningDate,

        Set<RoleName> roles,
        Set<Long> departmentIds,

        Long reportsToId,
        String reportsToName,

        boolean enabled,
        boolean mustChangePassword,

        LocalDateTime createdAt,
        LocalDateTime updatedAt

) {
}
