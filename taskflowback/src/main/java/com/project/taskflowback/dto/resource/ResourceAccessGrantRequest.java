package com.project.taskflowback.dto.resource;

import com.project.taskflowback.model.ResourcePermission;
import jakarta.validation.constraints.NotNull;

public record ResourceAccessGrantRequest(

        @NotNull(message = "Employee profile ID is required")
        Long employeeId,

        @NotNull(message = "Permission is required")
        ResourcePermission permission,

        Boolean revoked

) {
}