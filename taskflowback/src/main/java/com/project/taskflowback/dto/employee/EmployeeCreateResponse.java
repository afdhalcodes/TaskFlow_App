package com.project.taskflowback.dto.employee;

public record EmployeeCreateResponse(
        EmployeeResponse employee,
        boolean credentialsEmailSent,
        String message
) {
}
