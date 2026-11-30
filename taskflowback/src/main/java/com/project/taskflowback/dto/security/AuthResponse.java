package com.project.taskflowback.dto.security;

import java.util.List;

public record AuthResponse(
        Long id,
        String username,
        String email,
        List<String> roles,
        boolean mustChangePassword
) {
}
