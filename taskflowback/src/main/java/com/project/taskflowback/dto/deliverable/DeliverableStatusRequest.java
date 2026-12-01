package com.project.taskflowback.dto.deliverable;

import com.project.taskflowback.model.DeliverableStatus;
import jakarta.validation.constraints.NotNull;

public record DeliverableStatusRequest(

        @NotNull(message = "Deliverable status is required")
        DeliverableStatus status

) {
}