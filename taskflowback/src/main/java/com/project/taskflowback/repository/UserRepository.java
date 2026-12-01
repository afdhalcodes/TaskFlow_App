package com.project.taskflowback.repository;

import com.project.taskflowback.model.security.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface UserRepository extends JpaRepository<User,Long> {

    boolean existsByUsernameIgnoreCaseAndIdNot(String username, Long id);

    boolean existsByEmailIgnoreCaseAndIdNot(String email, Long id);

    // Find User using username or email
    Optional<User> findByEmailIgnoreCaseOrUsernameIgnoreCase(String email,String username);

    // To find User using username
    Optional<User> findByUsernameIgnoreCase(String username);

    // To find User using email
    Optional<User> findByEmailIgnoreCase(String email);

    // To check whether username exist or not
    boolean existsByUsernameIgnoreCase(String username);

    // To check whether email exist or not
    boolean existsByEmailIgnoreCase(String email);
}
