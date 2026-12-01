package com.project.taskflowback.dto.submission;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Size;

import java.util.List;

public record TaskSubmissionCreateRequest(

        @Size(max = 5000, message = "Submission note cannot exceed 5000 characters")
        String submissionNote,

        @NotEmpty(message = "At least one submission resource is required")
        @Valid
        List<SubmissionResourceItemRequest> resources

) {
}