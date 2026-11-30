package com.project.taskflowback.dto;

import java.util.List;

public record AuthResponse(
        Long id,
        String username,
        String email,
        List<String> roles
) {
}
