package com.project.taskflowback.dto.security;

public record SessionResponse(
        boolean authenticated,
        AuthResponse user
) {
}