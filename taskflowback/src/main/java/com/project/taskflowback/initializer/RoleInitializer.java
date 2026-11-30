package com.project.taskflowback.initializer;

import com.project.taskflowback.model.security.Role;
import com.project.taskflowback.model.security.RoleName;
import com.project.taskflowback.repository.RoleRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;
import org.springframework.core.annotation.Order;

@Order(1)
@Component
public class RoleInitializer implements CommandLineRunner {

    private static final Logger logger =
            LoggerFactory.getLogger(RoleInitializer.class);

    private final RoleRepository roleRepository;

    public RoleInitializer(RoleRepository roleRepository) {
        this.roleRepository = roleRepository;
    }

    @Override
    public void run(String... args) {

        logger.info("Checking application roles...");

        // For each roleName we are check role is available in the role table
        for (RoleName roleName : RoleName.values()) {

            if (roleRepository.findByRoleName(roleName).isEmpty()) {

                Role role = new Role(roleName);

                roleRepository.save(role);

                logger.info("Created role: {}", roleName);

            } else {

                logger.info("Role already exists: {}", roleName);
            }
        }

        logger.info("Role initialization completed.");
    }
}
