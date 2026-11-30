package com.project.taskflowback.repository;

import com.project.taskflowback.model.security.Role;
import com.project.taskflowback.model.security.RoleName;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface RoleRepository extends JpaRepository<Role,Long> {

    // Find Role using the role_name
    Optional<Role> findByRoleName(RoleName roleName);

    // Give all the available roles
    List<Role> findAllByOrderByRoleNameAsc();
}
