package com.project.taskflowback.dto.security;

public record ChangePasswordResponse(
        String message,
        boolean mustChangePassword
) {
}
