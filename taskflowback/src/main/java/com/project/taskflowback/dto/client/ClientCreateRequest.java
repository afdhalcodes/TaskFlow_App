package com.project.taskflowback.dto.client;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public record ClientCreateRequest(

        @NotBlank(message = "Client name is required")
        @Size(max = 150, message = "Client name cannot exceed 150 characters")
        String clientName,

        @NotBlank(message = "Contact person is required")
        @Size(max = 150, message = "Contact person cannot exceed 150 characters")
        String contactPerson,

        @Email(message = "Please provide a valid email address")
        @Size(max = 150, message = "Email cannot exceed 150 characters")
        String email,

        @Size(max = 20, message = "Phone number cannot exceed 20 characters")
        String phone,

        @Size(max = 500, message = "Address cannot exceed 500 characters")
        String address,

        @Size(max = 1000, message = "Description cannot exceed 1000 characters")
        String description,

        LocalDate deadlineDate,

        @NotNull(message = "Manager assignment is required")
        Long managerId

) {
}