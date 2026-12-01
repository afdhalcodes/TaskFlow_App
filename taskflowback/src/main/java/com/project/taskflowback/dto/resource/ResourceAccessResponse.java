package com.project.taskflowback.dto.resource;

import com.project.taskflowback.model.ResourcePermission;

import java.time.LocalDateTime;

public record ResourceAccessResponse(

        Long id,
        Long resourceId,
        Long employeeId,
        String employeeName,
        ResourcePermission permission,
        boolean revoked,
        Long grantedByProfileId,
        String grantedByName,
        LocalDateTime grantedAt

) {
}