package com.project.taskflowback.dto.employee;

import com.project.taskflowback.model.security.RoleName;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.util.Set;

public record EmployeeCreateRequest(

        @NotBlank(message = "Username is required")
        @Size(min = 3, max = 50, message = "Username must contain between 3 and 50 characters")
        String username,

        @NotBlank(message = "Email is required")
        @Email(message = "Please provide a valid email address")
        @Size(max = 150, message = "Email cannot exceed 150 characters")
        String email,

        @NotBlank(message = "Employee code is required")
        @Size(max = 30, message = "Employee code cannot exceed 30 characters")
        String employeeCode,

        @NotBlank(message = "Full name is required")
        @Size(max = 150, message = "Full name cannot exceed 150 characters")
        String fullName,

        @Size(max = 20, message = "Phone number cannot exceed 20 characters")
        String phone,

        @NotBlank(message = "Designation is required")
        @Size(max = 100, message = "Designation cannot exceed 100 characters")
        String designation,

        @NotNull(message = "Joining date is required")
        LocalDate joiningDate,

        @NotEmpty(message = "A role must be assigned")
        @Size(min = 1, max = 1, message = "Each user can only have a single role")
        Set<RoleName> roleNames,

        @NotEmpty(message = "At least one department must be assigned")
        Set<Long> departmentIds,

        Long reportsToId

) {
}