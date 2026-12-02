package com.project.taskflowback.service;

import com.project.taskflowback.dto.employee.EmployeeCreateRequest;
import com.project.taskflowback.dto.employee.EmployeeResponse;
import com.project.taskflowback.dto.employee.EmployeeStatusRequest;
import com.project.taskflowback.dto.employee.EmployeeUpdateRequest;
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
import java.util.stream.Collectors;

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

        if (userRepository.existsByUsernameIgnoreCase(username)) {
            throw new ResourceAlreadyExistsException("Username already exists: " + username);
        }
        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw new ResourceAlreadyExistsException("Email already exists: " + email);
        }
        if (employeeProfileRepository.existsByEmployeeCodeIgnoreCase(employeeCode)) {
            throw new ResourceAlreadyExistsException("Employee code already exists: " + employeeCode);
        }

        Set<Role> roles = resolveRoles(request.roleNames(), false);
        Set<Department> departments = resolveDepartments(request.departmentIds(), Set.of(), true);
        EmployeeProfile reportingManager = resolveReportingPerson(request.reportsToId(), null);

        String temporaryPassword = passwordGenerator.generatePassword();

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

        EmployeeProfile savedEmployee = employeeProfileRepository.save(employee);

        return new EmployeeCreationResult(mapToResponse(savedEmployee), temporaryPassword);
    }

    @Transactional
    public EmployeeResponse updateEmployee(
            Long employeeId,
            EmployeeUpdateRequest request,
            Authentication authentication
    ) {
        EmployeeProfile employee = employeeProfileRepository.findById(employeeId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Employee not found with ID: " + employeeId
                ));

        User user = employee.getUser();
        String username = request.username().trim();
        String email = request.email().trim().toLowerCase(Locale.ROOT);
        String employeeCode = request.employeeCode().trim();

        if (userRepository.existsByUsernameIgnoreCaseAndIdNot(username, user.getId())) {
            throw new ResourceAlreadyExistsException("Username already exists: " + username);
        }
        if (userRepository.existsByEmailIgnoreCaseAndIdNot(email, user.getId())) {
            throw new ResourceAlreadyExistsException("Email already exists: " + email);
        }
        if (employeeProfileRepository.existsByEmployeeCodeIgnoreCaseAndIdNot(employeeCode, employeeId)) {
            throw new ResourceAlreadyExistsException("Employee code already exists: " + employeeCode);
        }

        boolean currentlyAdmin = user.getRoles().stream()
                .anyMatch(r -> r.getRoleName() == RoleName.ROLE_ADMIN);

        UserPrincipal currentPrincipal = (UserPrincipal) authentication.getPrincipal();
        if (user.getId().equals(currentPrincipal.getId())
                && currentlyAdmin
                && !request.roleNames().contains(RoleName.ROLE_ADMIN)) {
            throw new IllegalArgumentException("You cannot remove ROLE_ADMIN from your own account");
        }

        Set<Role> roles = resolveRoles(request.roleNames(), currentlyAdmin);
        boolean willBeAdmin = roles.stream().anyMatch(r -> r.getRoleName() == RoleName.ROLE_ADMIN);

        Set<Long> existingDeptIds = employee.getDepartments().stream()
                .map(Department::getId)
                .collect(Collectors.toSet());
        Set<Department> departments = resolveDepartments(
                request.departmentIds(),
                existingDeptIds,
                !willBeAdmin
        );

        // Ensure no department headed by this employee is removed from their departments
        Set<Long> nextDeptIds = departments.stream()
                .map(Department::getId)
                .collect(Collectors.toSet());
        for (Department headedDept : departmentRepository.findAllByDepartmentHead_Id(employeeId)) {
            if (!nextDeptIds.contains(headedDept.getId())) {
                throw new IllegalArgumentException(
                        "Cannot remove department '" + headedDept.getDepartmentName()
                                + "' because this employee is currently assigned as its department head"
                );
            }
        }

        EmployeeProfile reportingManager = resolveReportingPerson(request.reportsToId(), employee);

        user.setUsername(username);
        user.setEmail(email);
        user.setRoles(roles);
        userRepository.save(user);

        employee.setEmployeeCode(employeeCode);
        employee.setFullName(request.fullName().trim());
        employee.setPhone(trimOrNull(request.phone()));
        employee.setDesignation(request.designation().trim());
        employee.setJoiningDate(request.joiningDate());
        employee.setDepartments(departments);
        employee.setReportsTo(reportingManager);

        return mapToResponse(employeeProfileRepository.save(employee));
    }

    @Transactional
    public EmployeeResponse updateEmployeeStatus(
            Long employeeId,
            EmployeeStatusRequest request,
            Authentication authentication
    ) {
        EmployeeProfile employee = employeeProfileRepository.findById(employeeId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Employee not found with ID: " + employeeId
                ));

        User user = employee.getUser();
        UserPrincipal currentPrincipal = (UserPrincipal) authentication.getPrincipal();

        if (!request.enabled() && user.getId().equals(currentPrincipal.getId())) {
            throw new IllegalArgumentException("You cannot disable your own account");
        }

        user.setEnabled(request.enabled());
        userRepository.save(user);

        return mapToResponse(employee);
    }

    @Transactional(readOnly = true)
    public EmployeeResponse getMyProfile(Authentication authentication) {
        UserPrincipal principal = (UserPrincipal) authentication.getPrincipal();
        EmployeeProfile profile = employeeProfileRepository.findByUser_Id(principal.getId())
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Employee profile not found for the current user"
                ));
        return mapToResponse(profile);
    }

    @Transactional(readOnly = true)
    public List<EmployeeResponse> getAssignableLeads() {
        return employeeProfileRepository
                .findDistinctByUser_Roles_RoleNameIn(
                        Set.of(RoleName.ROLE_MANAGER, RoleName.ROLE_TEAM_LEAD)
                )
                .stream()
                .filter(emp -> emp.getUser().isEnabled())
                .sorted(Comparator.comparing(
                        EmployeeProfile::getFullName,
                        String.CASE_INSENSITIVE_ORDER
                ))
                .map(this::mapToResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<EmployeeResponse> getAllEmployees(
            String search,
            RoleName role,
            Long departmentId,
            Boolean enabled,
            Long reportsToId,
            Authentication authentication
    ) {
        Set<RoleName> userRoles = getUserRoles(authentication);
        List<EmployeeProfile> visibleList;

        if (userRoles.contains(RoleName.ROLE_ADMIN)) {
            visibleList = employeeProfileRepository.findAll();
        } else {
            Set<RoleName> visibleRoles = new HashSet<>();

            if (userRoles.contains(RoleName.ROLE_MANAGER)) {
                visibleRoles.add(RoleName.ROLE_TEAM_LEAD);
                visibleRoles.add(RoleName.ROLE_EMPLOYEE);
            }
            if (userRoles.contains(RoleName.ROLE_TEAM_LEAD)) {
                visibleRoles.add(RoleName.ROLE_EMPLOYEE);
            }

            Map<Long, EmployeeProfile> visibleEmployees = new LinkedHashMap<>();

            if (!visibleRoles.isEmpty()) {
                for (EmployeeProfile emp : employeeProfileRepository
                        .findDistinctByUser_Roles_RoleNameIn(visibleRoles)) {
                    visibleEmployees.put(emp.getId(), emp);
                }
            }

            if (userRoles.contains(RoleName.ROLE_EMPLOYEE)) {
                UserPrincipal principal = (UserPrincipal) authentication.getPrincipal();
                employeeProfileRepository.findByUser_Id(principal.getId())
                        .ifPresent(emp -> visibleEmployees.put(emp.getId(), emp));
            }

            visibleList = new ArrayList<>(visibleEmployees.values());
        }

        String q = trimOrNull(search);
        String queryLower = q == null ? null : q.toLowerCase(Locale.ROOT);

        return visibleList.stream()
                .filter(emp -> matchesFilters(emp, queryLower, role, departmentId, enabled, reportsToId))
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
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Employee not found with ID: " + employeeId
                ));

        Set<RoleName> userRoles = getUserRoles(authentication);

        if (userRoles.contains(RoleName.ROLE_ADMIN)) {
            return mapToResponse(employee);
        }

        UserPrincipal principal = (UserPrincipal) authentication.getPrincipal();
        if (employee.getUser().getId().equals(principal.getId())) {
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

        boolean hasPermission = employee.getUser().getRoles().stream()
                .anyMatch(role -> visibleRoles.contains(role.getRoleName()));

        if (!hasPermission) {
            throw new AccessDeniedException(
                    "You do not have permission to view this employee"
            );
        }

        return mapToResponse(employee);
    }

    // HELPER METHODS

    private boolean matchesFilters(
            EmployeeProfile emp,
            String queryLower,
            RoleName role,
            Long departmentId,
            Boolean enabled,
            Long reportsToId
    ) {
        if (enabled != null && emp.getUser().isEnabled() != enabled) {
            return false;
        }
        if (role != null && emp.getUser().getRoles().stream()
                .noneMatch(r -> r.getRoleName() == role)) {
            return false;
        }
        if (departmentId != null && emp.getDepartments().stream()
                .noneMatch(d -> d.getId().equals(departmentId))) {
            return false;
        }
        if (reportsToId != null && (emp.getReportsTo() == null
                || !emp.getReportsTo().getId().equals(reportsToId))) {
            return false;
        }
        if (queryLower != null) {
            boolean matches = emp.getFullName().toLowerCase(Locale.ROOT).contains(queryLower)
                    || emp.getEmployeeCode().toLowerCase(Locale.ROOT).contains(queryLower)
                    || emp.getUser().getUsername().toLowerCase(Locale.ROOT).contains(queryLower)
                    || emp.getUser().getEmail().toLowerCase(Locale.ROOT).contains(queryLower)
                    || emp.getDesignation().toLowerCase(Locale.ROOT).contains(queryLower);
            if (!matches) {
                return false;
            }
        }
        return true;
    }

    private Set<RoleName> getUserRoles(Authentication authentication) {
        UserPrincipal principal = (UserPrincipal) authentication.getPrincipal();
        return principal.getAuthorities().stream()
                .map(authority -> RoleName.valueOf(authority.getAuthority()))
                .collect(Collectors.toSet());
    }

    private Set<Role> resolveRoles(Set<RoleName> roleNames, boolean allowExistingAdminRole) {
        if (roleNames == null || roleNames.size() != 1) {
            throw new IllegalArgumentException("Each user must have exactly one role");
        }

        RoleName roleName = roleNames.iterator().next();
        if (roleName == RoleName.ROLE_ADMIN && !allowExistingAdminRole) {
            throw new IllegalArgumentException(
                    "ADMIN role cannot be assigned through employee management"
            );
        }

        Role role = roleRepository.findByRoleName(roleName)
                .orElseThrow(() -> new ResourceNotFoundException("Role not found: " + roleName));
        return new HashSet<>(Set.of(role));
    }

    private Set<Department> resolveDepartments(
            Set<Long> departmentIds,
            Set<Long> alreadyAssignedDeptIds,
            boolean requireAtLeastOne
    ) {
        if (departmentIds == null || departmentIds.isEmpty()) {
            if (requireAtLeastOne) {
                throw new IllegalArgumentException("At least one department must be assigned");
            }
            return new HashSet<>();
        }

        Set<Department> departments =
                new HashSet<>(departmentRepository.findAllById(departmentIds));

        if (departments.size() != departmentIds.size()) {
            throw new ResourceNotFoundException("One or more departments were not found");
        }

        for (Department department : departments) {
            if (!department.isActive() && !alreadyAssignedDeptIds.contains(department.getId())) {
                throw new IllegalArgumentException(
                        "Cannot assign an employee to inactive department: "
                                + department.getDepartmentName()
                );
            }
        }
        return departments;
    }

    private EmployeeProfile resolveReportingPerson(
            Long reportsToId,
            EmployeeProfile currentEmployee
    ) {
        if (reportsToId == null) {
            return null;
        }

        if (currentEmployee != null && reportsToId.equals(currentEmployee.getId())) {
            throw new IllegalArgumentException("An employee cannot report to themselves");
        }

        EmployeeProfile manager = employeeProfileRepository.findById(reportsToId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Reporting Person not found with ID: " + reportsToId
                ));

        if (!manager.getUser().isEnabled()) {
            throw new IllegalArgumentException(
                    "The selected reporting person has a disabled account"
            );
        }

        // Prevent circular reporting chains (e.g. A -> B -> A)
        if (currentEmployee != null) {
            Set<Long> visited = new HashSet<>();
            EmployeeProfile cursor = manager.getReportsTo();
            while (cursor != null && visited.add(cursor.getId())) {
                if (cursor.getId().equals(currentEmployee.getId())) {
                    throw new IllegalArgumentException(
                            "Circular reporting hierarchy is not allowed"
                    );
                }
                cursor = cursor.getReportsTo();
            }
        }

        return manager;
    }

    private EmployeeResponse mapToResponse(EmployeeProfile employee) {
        User user = employee.getUser();

        Set<RoleName> roles = user.getRoles().stream()
                .map(Role::getRoleName)
                .collect(Collectors.toSet());

        Set<Long> departmentIds = employee.getDepartments().stream()
                .map(Department::getId)
                .collect(Collectors.toSet());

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