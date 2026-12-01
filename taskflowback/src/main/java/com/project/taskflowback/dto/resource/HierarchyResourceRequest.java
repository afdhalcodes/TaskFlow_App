package com.project.taskflowback.dto.resource;

import com.project.taskflowback.model.ResourceCategory;
import com.project.taskflowback.model.ResourceType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDateTime;

public record HierarchyResourceRequest(

        @NotBlank(message = "Resource name is required")
        @Size(max = 255, message = "Resource name cannot exceed 255 characters")
        String resourceName,

        @NotBlank(message = "Resource URL is required")
        @Size(max = 1000, message = "Resource URL cannot exceed 1000 characters")
        String resourceUrl,

        @NotNull(message = "Resource type is required")
        ResourceType resourceType,

        @NotNull(message = "Resource category is required")
        ResourceCategory resourceCategory,

        @Size(max = 5000, message = "Description cannot exceed 5000 characters")
        String description,

        LocalDateTime releaseAt,

        LocalDateTime expiryAt

) {
}