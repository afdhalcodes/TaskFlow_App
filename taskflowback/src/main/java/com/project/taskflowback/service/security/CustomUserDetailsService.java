package com.project.taskflowback.service.security;

import com.project.taskflowback.model.security.User;
import com.project.taskflowback.repository.UserRepository;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class CustomUserDetailsService implements UserDetailsService {

    private final UserRepository userRepository;

    public CustomUserDetailsService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @Override
    public UserPrincipal loadUserByUsername(String identifier)
            throws UsernameNotFoundException {

        // Find the user using their username
        User user = userRepository.
                findByEmailIgnoreCaseOrUsernameIgnoreCase(identifier,identifier)
                .orElseThrow(() ->
                        new UsernameNotFoundException(
                                "User not found: " + identifier
                        )
                );

        // Convert the user's database roles into Spring Security authorities
        List<SimpleGrantedAuthority> authorities =
                user.getRoles()
                        .stream()
                        .map(role -> new SimpleGrantedAuthority(
                                role.getRoleName().name()
                        ))
                        .toList();

        // Return the user details required by Spring Security
        return new UserPrincipal(user,authorities);
    }
}
