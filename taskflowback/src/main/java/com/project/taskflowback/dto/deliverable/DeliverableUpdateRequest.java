package com.project.taskflowback.dto.deliverable;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public record DeliverableUpdateRequest(

        @NotBlank(message = "Deliverable name is required")
        @Size(max = 255, message = "Deliverable name cannot exceed 255 characters")
        String name,

        @Size(max = 5000, message = "Description cannot exceed 5000 characters")
        String description,

        LocalDate startDate,

        LocalDate dueDate

) {
}