package com.project.taskflowback.service.security;

import com.project.taskflowback.dto.security.AuthResponse;
import com.project.taskflowback.dto.security.ChangePasswordRequest;
import com.project.taskflowback.dto.security.ChangePasswordResponse;
import com.project.taskflowback.dto.security.LoginRequest;
import com.project.taskflowback.exception.InvalidCredentialsException;
import com.project.taskflowback.exception.ResourceNotFoundException;
import com.project.taskflowback.model.security.User;
import com.project.taskflowback.repository.UserRepository;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.authentication.session.SessionAuthenticationStrategy;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class AuthService {

    private final AuthenticationManager authenticationManager;
    private final SessionAuthenticationStrategy sessionAuthenticationStrategy;
    private final SecurityContextRepository securityContextRepository;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public AuthService(
            AuthenticationManager authenticationManager,
            SessionAuthenticationStrategy sessionAuthenticationStrategy,
            SecurityContextRepository securityContextRepository,
            UserRepository userRepository,
            PasswordEncoder passwordEncoder
    ) {
        this.authenticationManager = authenticationManager;
        this.sessionAuthenticationStrategy = sessionAuthenticationStrategy;
        this.securityContextRepository = securityContextRepository;
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
    }

    public AuthResponse login(
            LoginRequest request,
            HttpServletRequest httpRequest,
            HttpServletResponse httpResponse
    ) {

        Authentication authentication;

        try {

            authentication = authenticationManager.authenticate(
                    UsernamePasswordAuthenticationToken.unauthenticated(
                            request.identifier(),
                            request.password()
                    )
            );

        } catch (AuthenticationException exception) {

            SecurityContextHolder.clearContext();

            throw new InvalidCredentialsException(
                    "Invalid username/email or password"
            );
        }

        // Protect against session fixation.
        sessionAuthenticationStrategy.onAuthentication(
                authentication,
                httpRequest,
                httpResponse
        );

        // Create authenticated security context.
        SecurityContext securityContext =
                SecurityContextHolder.createEmptyContext();

        securityContext.setAuthentication(authentication);

        SecurityContextHolder.setContext(securityContext);

        // Explicitly save the context into the HTTP session.
        securityContextRepository.saveContext(
                securityContext,
                httpRequest,
                httpResponse
        );

        return buildAuthResponse(authentication);
    }

    public AuthResponse getCurrentUser(Authentication authentication) {

        return buildAuthResponse(authentication);
    }

    @Transactional
    public ChangePasswordResponse changePassword(
            ChangePasswordRequest request,
            Authentication authentication
    ) {

        UserPrincipal userPrincipal =
                (UserPrincipal) authentication.getPrincipal();

        // Confirm that both new password fields match.
        if (!request.newPassword().equals(request.confirmNewPassword())) {
            throw new IllegalArgumentException(
                    "New password and confirmation password do not match"
            );
        }

        // Load the latest user record from the database.
        User user = userRepository.findById(userPrincipal.getId())
                .orElseThrow(() ->
                        new ResourceNotFoundException("User not found")
                );

        // Verify the current password.
        if (!passwordEncoder.matches(
                request.currentPassword(),
                user.getPassword()
        )) {
            throw new IllegalArgumentException(
                    "Current password is incorrect"
            );
        }

        // Prevent the user from reusing the current password.
        if (passwordEncoder.matches(
                request.newPassword(),
                user.getPassword()
        )) {
            throw new IllegalArgumentException(
                    "New password must be different from the current password"
            );
        }

        // Encode and save the new password.
        String encodedPassword =
                passwordEncoder.encode(request.newPassword());

        user.setPassword(encodedPassword);
        user.setMustChangePassword(false);

        userRepository.save(user);

        // Update the principal stored in the current session.
        userPrincipal.updatePassword(encodedPassword);

        return new ChangePasswordResponse(
                "Password changed successfully",
                false
        );
    }

    private AuthResponse buildAuthResponse(Authentication authentication) {

        UserPrincipal userPrincipal =
                (UserPrincipal) authentication.getPrincipal();

        List<String> roles = userPrincipal.getAuthorities()
                .stream()
                .map(authority -> authority.getAuthority())
                .toList();

        return new AuthResponse(
                userPrincipal.getId(),
                userPrincipal.getUsername(),
                userPrincipal.getEmail(),
                roles,
                userPrincipal.isMustChangePassword()
        );
    }
}
