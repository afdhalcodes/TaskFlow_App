package com.project.taskflowback.dto.resource;

import com.project.taskflowback.model.ResourcePermission;
import com.project.taskflowback.model.ResourceType;

import java.time.LocalDateTime;

public record ResourceAccessLinkResponse(

        Long resourceId,
        String resourceName,
        String resourceUrl,
        ResourceType resourceType,
        ResourcePermission grantedPermission,
        LocalDateTime releaseAt,
        LocalDateTime expiryAt

) {
}