package com.project.taskflowback.service;

import com.project.taskflowback.dto.employee.EmployeeCreateRequest;
import com.project.taskflowback.dto.employee.EmployeeResponse;
import com.project.taskflowback.exception.ResourceAlreadyExistsException;
import com.project.taskflowback.exception.ResourceNotFoundException;
import com.project.taskflowback.model.Department;
import com.project.taskflowback.model.EmployeeProfile;
import com.project.taskflowback.model.security.Role;
import com.project.taskflowback.model.security.RoleName;
import com.project.taskflowback.model.security.User;
import com.project.taskflowback.repository.DepartmentRepository;
import com.project.taskflowback.repository.EmployeeProfileRepository;
import com.project.taskflowback.repository.RoleRepository;
import com.project.taskflowback.repository.UserRepository;
import com.project.taskflowback.service.security.UserPrincipal;
import com.project.taskflowback.util.TemporaryPasswordGenerator;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

@Service
public class EmployeeService {

    private final UserRepository userRepository;
    private final EmployeeProfileRepository employeeProfileRepository;
    private final RoleRepository roleRepository;
    private final DepartmentRepository departmentRepository;
    private final PasswordEncoder passwordEncoder;
    private final TemporaryPasswordGenerator passwordGenerator;

    public EmployeeService(
            UserRepository userRepository,
            EmployeeProfileRepository employeeProfileRepository,
            RoleRepository roleRepository,
            DepartmentRepository departmentRepository,
            PasswordEncoder passwordEncoder,
            TemporaryPasswordGenerator passwordGenerator
    ) {
        this.userRepository = userRepository;
        this.employeeProfileRepository = employeeProfileRepository;
        this.roleRepository = roleRepository;
        this.departmentRepository = departmentRepository;
        this.passwordEncoder = passwordEncoder;
        this.passwordGenerator = passwordGenerator;
    }

    @Transactional
    public EmployeeCreationResult createEmployee(EmployeeCreateRequest request) {

        String username = request.username().trim();

        String email = request.email().trim().toLowerCase(Locale.ROOT);

        String employeeCode = request.employeeCode().trim();

        // Check Username uniqueness
        if (userRepository.existsByUsernameIgnoreCase(username)) {
            throw new ResourceAlreadyExistsException(
                    "Username already exists: " + username
            );
        }

        // Check email uniqueness
        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw new ResourceAlreadyExistsException(
                    "Email already exists: " + email
            );
        }

        // Check employee code uniqueness
        if (employeeProfileRepository.existsByEmployeeCodeIgnoreCase(employeeCode)) {
            throw new ResourceAlreadyExistsException(
                    "Employee code already exists: " + employeeCode
            );
        }

        Set<Role> roles = resolveRoles(request.roleNames());

        // Resolve and validate active departments
        Set<Department> departments =
                resolveDepartments(request.departmentIds());

        // Resolve reporting manager, if provided
        EmployeeProfile reportingManager = resolveReportingPerson(
                request.reportsToId()
        );

        String temporaryPassword = passwordGenerator.generatePassword();

        // Create login account
        User user = new User();

        user.setUsername(username);
        user.setEmail(email);
        user.setPassword(passwordEncoder.encode(temporaryPassword));
        user.setEnabled(true);
        user.setMustChangePassword(true);
        user.setRoles(roles);

        User savedUser = userRepository.save(user);

        EmployeeProfile employee = new EmployeeProfile();

        employee.setUser(savedUser);
        employee.setEmployeeCode(employeeCode);
        employee.setFullName(request.fullName().trim());
        employee.setPhone(trimOrNull(request.phone()));
        employee.setDesignation(request.designation().trim());
        employee.setJoiningDate(request.joiningDate());
        employee.setDepartments(departments);
        employee.setReportsTo(reportingManager);

        EmployeeProfile savedEmployee =
                employeeProfileRepository.save(employee);

        EmployeeResponse response = mapToResponse(savedEmployee);

        // Internal result only. Do not return the temporary password from an API.
        return new EmployeeCreationResult(response, temporaryPassword);
    }

    @Transactional(readOnly = true)
    public List<EmployeeResponse> getAllEmployees(
            Authentication authentication
    ) {

        Set<RoleName> userRoles = getUserRoles(authentication);

        // Admin can view every employee.
        if (userRoles.contains(RoleName.ROLE_ADMIN)) {

            return employeeProfileRepository.findAll()
                    .stream()
                    .sorted(Comparator.comparing(
                            EmployeeProfile::getFullName,
                            String.CASE_INSENSITIVE_ORDER
                    ))
                    .map(this::mapToResponse)
                    .toList();
        }

        Set<RoleName> visibleRoles = new HashSet<>();

        // Manager can view Team Leads.
        if (userRoles.contains(RoleName.ROLE_MANAGER)) {
            visibleRoles.add(RoleName.ROLE_TEAM_LEAD);
            visibleRoles.add(RoleName.ROLE_EMPLOYEE);
        }

        // Team Lead can view Employees.
        if (userRoles.contains(RoleName.ROLE_TEAM_LEAD)) {
            visibleRoles.add(RoleName.ROLE_EMPLOYEE);
        }

        Map<Long, EmployeeProfile> visibleEmployees =
                new LinkedHashMap<>();

        // Retrieve employees based on the roles they have.
        if (!visibleRoles.isEmpty()) {

            List<EmployeeProfile> employees =
                    employeeProfileRepository
                            .findDistinctByUser_Roles_RoleNameIn(visibleRoles);

            for (EmployeeProfile employee : employees) {
                visibleEmployees.put(employee.getId(), employee);
            }
        }

        // Employees can always view their own profile.
        if (userRoles.contains(RoleName.ROLE_EMPLOYEE)) {

            UserPrincipal principal =
                    (UserPrincipal) authentication.getPrincipal();

            employeeProfileRepository.findByUser_Id(principal.getId())
                    .ifPresent(employee ->
                            visibleEmployees.put(employee.getId(), employee)
                    );
        }

        return visibleEmployees.values()
                .stream()
                .sorted(Comparator.comparing(
                        EmployeeProfile::getFullName,
                        String.CASE_INSENSITIVE_ORDER
                ))
                .map(this::mapToResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public EmployeeResponse getEmployeeById(
            Long employeeId,
            Authentication authentication
    ) {

        EmployeeProfile employee = employeeProfileRepository.findById(employeeId)
                .orElseThrow(() ->
                        new ResourceNotFoundException(
                                "Employee not found with ID: " + employeeId
                        )
                );

        Set<RoleName> userRoles = getUserRoles(authentication);

        // Admin can view every employee.
        if (userRoles.contains(RoleName.ROLE_ADMIN)) {
            return mapToResponse(employee);
        }

        UserPrincipal principal =
                (UserPrincipal) authentication.getPrincipal();

        // Employees can always view their own profile.
        boolean isOwnProfile =
                employee.getUser().getId().equals(principal.getId());

        if (isOwnProfile) {
            return mapToResponse(employee);
        }

        Set<RoleName> visibleRoles = new HashSet<>();

        if (userRoles.contains(RoleName.ROLE_MANAGER)) {
            visibleRoles.add(RoleName.ROLE_TEAM_LEAD);
            visibleRoles.add(RoleName.ROLE_EMPLOYEE);
        }

        if (userRoles.contains(RoleName.ROLE_TEAM_LEAD)) {
            visibleRoles.add(RoleName.ROLE_EMPLOYEE);
        }

        boolean hasPermission = employee.getUser().getRoles()
                .stream()
                .anyMatch(role ->
                        visibleRoles.contains(role.getRoleName())
                );

        if (!hasPermission) {
            throw new AccessDeniedException(
                    "You do not have permission to view this employee"
            );
        }

        return mapToResponse(employee);
    }

    private Set<RoleName> getUserRoles(Authentication authentication) {

        UserPrincipal principal =
                (UserPrincipal) authentication.getPrincipal();

        return principal.getAuthorities()
                .stream()
                .map(authority ->
                        RoleName.valueOf(authority.getAuthority())
                )
                .collect(java.util.stream.Collectors.toSet());
    }

    private Set<Role> resolveRoles(Set<RoleName> roleNames) {

        if (roleNames == null || roleNames.isEmpty()) {
            throw new IllegalArgumentException(
                    "At least one role must be assigned"
            );
        }

        if (roleNames.contains(RoleName.ROLE_ADMIN)) {
            throw new IllegalArgumentException(
                    "ADMIN role cannot be assigned through employee creation"
            );
        }

        Set<Role> roles = new HashSet<>();

        for (RoleName roleName : roleNames) {

            Role role = roleRepository.findByRoleName(roleName)
                    .orElseThrow(() ->
                            new ResourceNotFoundException(
                                    "Role not found: " + roleName
                            )
                    );

            roles.add(role);
        }

        return roles;
    }

    private Set<Department> resolveDepartments(Set<Long> departmentIds) {

        if (departmentIds == null || departmentIds.isEmpty()) {
            throw new IllegalArgumentException(
                    "At least one department must be assigned"
            );
        }

        Set<Department> departments =
                new HashSet<>(departmentRepository.findAllById(departmentIds));

        // Check that every requested department exists
        if (departments.size() != departmentIds.size()) {
            throw new ResourceNotFoundException(
                    "One or more departments were not found"
            );
        }

        // Only active departments can receive new employee assignments
        for (Department department : departments) {

            if (!department.isActive()) {
                throw new IllegalArgumentException(
                        "Cannot assign an employee to inactive department: "
                                + department.getDepartmentName()
                );
            }
        }

        return departments;
    }

    private EmployeeProfile resolveReportingPerson(Long reportsToId) {

        if (reportsToId == null) {
            return null;
        }

        EmployeeProfile manager = employeeProfileRepository.findById(reportsToId)
                .orElseThrow(() ->
                        new ResourceNotFoundException(
                                "Reporting Person not found with ID: " + reportsToId
                        )
                );

        if (!manager.getUser().isEnabled()) {
            throw new IllegalArgumentException(
                    "The selected reporting person has a disabled account"
            );
        }

        return manager;
    }

    private EmployeeResponse mapToResponse(EmployeeProfile employee) {

        User user = employee.getUser();

        Set<RoleName> roles = user.getRoles()
                .stream()
                .map(Role::getRoleName)
                .collect(java.util.stream.Collectors.toSet());

        Set<Long> departmentIds = employee.getDepartments()
                .stream()
                .map(Department::getId)
                .collect(java.util.stream.Collectors.toSet());

        EmployeeProfile reportingManager = employee.getReportsTo();

        return new EmployeeResponse(
                employee.getId(),
                user.getId(),
                user.getUsername(),
                user.getEmail(),
                employee.getEmployeeCode(),
                employee.getFullName(),
                employee.getPhone(),
                employee.getDesignation(),
                employee.getJoiningDate(),
                roles,
                departmentIds,
                reportingManager == null ? null : reportingManager.getId(),
                reportingManager == null ? null : reportingManager.getFullName(),
                user.isEnabled(),
                user.isMustChangePassword(),
                employee.getCreatedAt(),
                employee.getUpdatedAt()
        );
    }

    private String trimOrNull(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }

        return value.trim();
    }

    public record EmployeeCreationResult(
            EmployeeResponse employee,
            String temporaryPassword
    ) {
    }
}
