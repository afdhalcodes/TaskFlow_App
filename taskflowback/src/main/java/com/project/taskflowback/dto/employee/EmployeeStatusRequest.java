package com.project.taskflowback.dto.employee;

import jakarta.validation.constraints.NotNull;

public record EmployeeStatusRequest(

        @NotNull(message = "Enabled status is required")
        Boolean enabled

) {
}