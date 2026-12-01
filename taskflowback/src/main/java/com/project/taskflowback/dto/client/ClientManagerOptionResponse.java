package com.project.taskflowback.dto.client;

public record ClientManagerOptionResponse(
        Long employeeId,
        String fullName,
        String employeeCode,
        String designation
) {
}