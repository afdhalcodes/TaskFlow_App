package com.project.taskflowback.initializer;

import com.project.taskflowback.model.security.Role;
import com.project.taskflowback.model.security.RoleName;
import com.project.taskflowback.model.security.User;
import com.project.taskflowback.repository.RoleRepository;
import com.project.taskflowback.repository.UserRepository;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.util.HashSet;
import java.util.Optional;

@Order(2)
@Component
public class AdminInitializer implements CommandLineRunner{

    private static final Logger logger =
            LoggerFactory.getLogger(AdminInitializer.class);

    private final UserRepository userRepository;
    private final RoleRepository roleRepository;
    private final PasswordEncoder passwordEncoder;

    @Value("${app.bootstrap-admin.username:}")
    private String adminUsername;

    @Value("${app.bootstrap-admin.email:}")
    private String adminEmail;

    @Value("${app.bootstrap-admin.password:}")
    private String adminPassword;

    public AdminInitializer(
            UserRepository userRepository,
            RoleRepository roleRepository,
            PasswordEncoder passwordEncoder
    ) {
        this.userRepository = userRepository;
        this.roleRepository = roleRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    @Transactional
    public void run(String... args) {

        logger.info("Checking initial Admin account...");

        validateConfiguration();

        Optional<User> usernameUser =
                userRepository.findByUsernameIgnoreCase(adminUsername);

        Optional<User> emailUser =
                userRepository.findByEmailIgnoreCase(adminEmail);

        // Both username and email already belong to the same account
        if (usernameUser.isPresent() &&
                emailUser.isPresent() &&
                usernameUser.get().getId().equals(emailUser.get().getId())) {

            User existingUser = usernameUser.get();

            boolean isAdmin = existingUser.getRoles()
                    .stream()
                    .anyMatch(role ->
                            role.getRoleName() == RoleName.ROLE_ADMIN
                    );

            if (isAdmin) {
                logger.info("Initial Admin account already exists.");
                return;
            }

            throw new IllegalStateException(
                    "Configured initial Admin account already exists "
                            + "without ROLE_ADMIN. No automatic role promotion "
                            + "was performed."
            );
        }

        // Avoid creating an account if either configured value
        // already belongs to another user
        if (usernameUser.isPresent() || emailUser.isPresent()) {

            throw new IllegalStateException(
                    "Initial Admin username or email already belongs "
                            + "to another account. Please check the "
                            + "bootstrap Admin configuration."
            );
        }

        // Retrieve the role created by RoleInitializer
        Role adminRole = roleRepository
                .findByRoleName(RoleName.ROLE_ADMIN)
                .orElseThrow(() ->
                        new IllegalStateException(
                                "ROLE_ADMIN was not initialized."
                        )
                );

        // Create the initial Admin user
        User admin = new User();

        admin.setUsername(adminUsername);
        admin.setEmail(adminEmail);
        admin.setPassword(passwordEncoder.encode(adminPassword));
        admin.setMustChangePassword(false);
        admin.setEnabled(true);
        admin.setRoles(new HashSet<>(java.util.Set.of(adminRole)));

        userRepository.save(admin);

        logger.info("Initial Admin account created successfully.");
    }

    private void validateConfiguration() {

        if (!StringUtils.hasText(adminUsername) ||
                !StringUtils.hasText(adminEmail) ||
                !StringUtils.hasText(adminPassword)) {

            throw new IllegalStateException(
                    "Initial Admin configuration is missing. "
                            + "Please configure TASKFLOW_ADMIN_USERNAME, "
                            + "TASKFLOW_ADMIN_EMAIL and "
                            + "TASKFLOW_ADMIN_PASSWORD."
            );
        }

        if (adminPassword.length() < 12) {

            throw new IllegalStateException(
                    "Initial Admin password must contain "
                            + "at least 12 characters."
            );
        }

        if (adminUsername.length() > 50 ||
                adminEmail.length() > 150) {

            throw new IllegalStateException(
                    "Initial Admin username or email exceeds "
                            + "the permitted database column length."
            );
        }
    }
}
