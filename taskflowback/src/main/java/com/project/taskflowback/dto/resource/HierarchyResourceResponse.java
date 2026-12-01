package com.project.taskflowback.dto.resource;

import com.project.taskflowback.model.NodeType;
import com.project.taskflowback.model.ResourceCategory;
import com.project.taskflowback.model.ResourceType;

import java.time.LocalDateTime;

public record HierarchyResourceResponse(

        Long id,
        Long nodeId,
        NodeType nodeType,

        String resourceName,
        // Masked as null for non-manager employees when outside [releaseAt, expiryAt]
        String resourceUrl,
        ResourceType resourceType,
        ResourceCategory resourceCategory,
        String description,

        LocalDateTime releaseAt,
        LocalDateTime expiryAt,
        boolean accessibleNow,

        Long uploadedByProfileId,
        String uploadedByName,
        LocalDateTime uploadedAt

) {
}