package com.project.taskflowback.dto.department;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record DepartmentRequest(

        @NotBlank(message = "Department name is required")
        @Size(max = 100, message = "Department name cannot exceed 100 characters")
        String departmentName,

        @Size(max = 500, message = "Description cannot exceed 500 characters")
        String description

) {
}
