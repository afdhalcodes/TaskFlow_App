package com.project.taskflowback.repository;

import com.project.taskflowback.model.EmployeeProfile;
import com.project.taskflowback.model.security.RoleName;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.Set;

@Repository
public interface EmployeeProfileRepository extends JpaRepository<EmployeeProfile,Long> {

    boolean existsByEmployeeCodeIgnoreCaseAndIdNot(String employeeCode, Long id);

    // Find Profile using the employee code
    Optional<EmployeeProfile> findByEmployeeCodeIgnoreCase(String employeeCode);

    // User is related to employee profile using that it will find profile using userId
    Optional<EmployeeProfile> findByUser_Id(Long userId);

    // Checks whether profile exists using employee_code
    boolean existsByEmployeeCodeIgnoreCase(String employeeCode);

    // Checks whether profile exists using userId
    boolean existsByUser_Id(Long userId);

    // Returns all the employees in the department
    List<EmployeeProfile> findAllByDepartments_Id(Long departmentId);

    // Returns list of profile containing the given full name or code
    List<EmployeeProfile> findByFullNameContainingIgnoreCaseOrEmployeeCodeContainingIgnoreCase(
            String fullName,
            String employeeCode
    );

    // Find employees who have any of the specified roles.
    List<EmployeeProfile> findDistinctByUser_Roles_RoleNameIn(
            Set<RoleName> roleNames
    );
}
