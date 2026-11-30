package com.project.taskflowback.controller;

import com.project.taskflowback.dto.security.AuthResponse;
import com.project.taskflowback.dto.security.ChangePasswordRequest;
import com.project.taskflowback.dto.security.ChangePasswordResponse;
import com.project.taskflowback.dto.security.LoginRequest;
import com.project.taskflowback.service.security.AuthService;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;

    public AuthController(AuthService authService) {
        this.authService = authService;
    }

    @GetMapping("/csrf")
    public ResponseEntity<Void> getCsrfToken() {

        return ResponseEntity.noContent().build();
    }

    @PostMapping("/login")
    public ResponseEntity<AuthResponse> login(
            @Valid @RequestBody LoginRequest request,
            HttpServletRequest httpRequest,
            HttpServletResponse httpResponse
    ) {

        AuthResponse response = authService.login(
                request,
                httpRequest,
                httpResponse
        );

        return ResponseEntity.ok(response);
    }

    @GetMapping("/me")
    public ResponseEntity<AuthResponse> getCurrentUser(
            Authentication authentication
    ) {

        AuthResponse response =
                authService.getCurrentUser(authentication);

        return ResponseEntity.ok(response);
    }

    @PostMapping("/change-password")
    public ResponseEntity<ChangePasswordResponse> changePassword(
            @Valid @RequestBody ChangePasswordRequest request,
            Authentication authentication
    ) {
        ChangePasswordResponse response =
                authService.changePassword(request, authentication);

        return ResponseEntity.ok(response);
    }
}
