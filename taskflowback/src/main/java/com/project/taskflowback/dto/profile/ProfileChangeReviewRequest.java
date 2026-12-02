package com.project.taskflowback.dto.profile;

import jakarta.validation.constraints.Size;

public record ProfileChangeReviewRequest(
        boolean approved,
        @Size(max = 500, message = "Review comment cannot exceed 500 characters")
        String comment
) {
}