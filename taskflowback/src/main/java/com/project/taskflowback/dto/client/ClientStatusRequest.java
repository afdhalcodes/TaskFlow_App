package com.project.taskflowback.dto.client;

import jakarta.validation.constraints.NotNull;

public record ClientStatusRequest(

        @NotNull(message = "Client status is required")
        Boolean active

) {
}