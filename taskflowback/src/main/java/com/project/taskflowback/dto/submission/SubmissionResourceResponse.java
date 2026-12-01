package com.project.taskflowback.dto.submission;

import com.project.taskflowback.model.SubmissionResourceType;

public record SubmissionResourceResponse(

        Long id,
        String resourceName,
        String resourceUrl,
        SubmissionResourceType resourceType

) {
}