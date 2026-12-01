package com.project.taskflowback.dto.submission;

import com.project.taskflowback.model.ReviewStatus;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record TaskSubmissionReviewRequest(

        @NotNull(message = "Review status is required")
        ReviewStatus reviewStatus,

        @Size(max = 5000, message = "Review comment cannot exceed 5000 characters")
        String reviewComment

) {
}