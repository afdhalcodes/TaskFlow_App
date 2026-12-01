package com.project.taskflowback.dto.submission;

import com.project.taskflowback.model.SubmissionResourceType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record SubmissionResourceItemRequest(

        @NotBlank(message = "Resource name is required")
        @Size(max = 255, message = "Resource name cannot exceed 255 characters")
        String resourceName,

        @NotBlank(message = "Resource URL is required")
        @Size(max = 1000, message = "Resource URL cannot exceed 1000 characters")
        String resourceUrl,

        @NotNull(message = "Resource type is required")
        SubmissionResourceType resourceType

) {
}