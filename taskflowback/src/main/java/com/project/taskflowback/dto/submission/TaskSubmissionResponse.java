package com.project.taskflowback.dto.submission;

import com.project.taskflowback.model.ReviewStatus;

import java.time.LocalDateTime;
import java.util.List;

public record TaskSubmissionResponse(

        Long id,
        Long taskId,
        String taskTitle,
        Long submittedByProfileId,
        String submittedByName,
        Integer submissionNumber,
        String submissionNote,
        ReviewStatus reviewStatus,
        String reviewComment,
        Long reviewedByProfileId,
        String reviewedByName,
        LocalDateTime submittedAt,
        LocalDateTime reviewedAt,
        List<SubmissionResourceResponse> resources

) {
}