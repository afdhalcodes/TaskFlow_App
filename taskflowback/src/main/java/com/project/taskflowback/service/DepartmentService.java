package com.project.taskflowback.service;

import com.project.taskflowback.dto.department.DepartmentHeadRequest;
import com.project.taskflowback.dto.department.DepartmentRequest;
import com.project.taskflowback.dto.department.DepartmentResponse;
import com.project.taskflowback.dto.department.DepartmentStatusRequest;
import com.project.taskflowback.exception.ResourceAlreadyExistsException;
import com.project.taskflowback.exception.ResourceNotFoundException;
import com.project.taskflowback.model.Department;
import com.project.taskflowback.model.EmployeeProfile;
import com.project.taskflowback.model.NotificationType;
import com.project.taskflowback.repository.DepartmentRepository;
import com.project.taskflowback.repository.EmployeeProfileRepository;
import org.springframework.data.domain.Sort;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class DepartmentService {

    private final DepartmentRepository departmentRepository;
    private final EmployeeProfileRepository employeeProfileRepository;
    private final NotificationService notificationService;

    public DepartmentService(
            DepartmentRepository departmentRepository,
            EmployeeProfileRepository employeeProfileRepository,
            NotificationService notificationService
    ) {
        this.departmentRepository = departmentRepository;
        this.employeeProfileRepository = employeeProfileRepository;
        this.notificationService = notificationService;
    }

    @Transactional
    public DepartmentResponse createDepartment(DepartmentRequest request) {

        String departmentName = request.departmentName().trim();

        if (departmentRepository.existsByDepartmentNameIgnoreCase(departmentName)) {
            throw new ResourceAlreadyExistsException(
                    "Department already exists: " + departmentName
            );
        }

        Department department = new Department();
        department.setDepartmentName(departmentName);
        department.setDescription(
                request.description() == null ? null : request.description().trim()
        );
        department.setActive(true);
        department.setDepartmentHead(null);

        Department savedDepartment = departmentRepository.save(department);
        return mapToResponse(savedDepartment);
    }

    @Transactional(readOnly = true)
    public List<DepartmentResponse> getAllDepartments(Authentication authentication) {
        List<Department> departments;

        if (hasAdminRole(authentication)) {
            departments = departmentRepository.findAll(
                    Sort.by(Sort.Direction.ASC, "departmentName")
            );
        } else {
            departments = departmentRepository.findAllByActiveTrueOrderByDepartmentNameAsc();
        }

        return departments.stream()
                .map(this::mapToResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public DepartmentResponse getDepartmentById(
            Long departmentId,
            Authentication authentication
    ) {
        Department department = findDepartmentById(departmentId);

        if (!hasAdminRole(authentication) && !department.isActive()) {
            throw new ResourceNotFoundException("Department not found");
        }

        return mapToResponse(department);
    }

    @Transactional
    public DepartmentResponse updateDepartment(
            Long departmentId,
            DepartmentRequest request
    ) {
        Department department = findDepartmentById(departmentId);
        String newDepartmentName = request.departmentName().trim();

        if (departmentRepository.existsByDepartmentNameIgnoreCaseAndIdNot(
                newDepartmentName, departmentId)) {
            throw new ResourceAlreadyExistsException(
                    "Department already exists: " + newDepartmentName
            );
        }

        department.setDepartmentName(newDepartmentName);
        department.setDescription(trimDescription(request.description()));

        return mapToResponse(departmentRepository.save(department));
    }

    @Transactional
    public DepartmentResponse updateDepartmentStatus(
            Long departmentId,
            DepartmentStatusRequest request
    ) {
        Department department = findDepartmentById(departmentId);
        department.setActive(request.active());

        return mapToResponse(departmentRepository.save(department));
    }

    @Transactional
    public DepartmentResponse updateDepartmentHead(
            Long departmentId,
            DepartmentHeadRequest request
    ) {
        Department department = findDepartmentById(departmentId);

        if (request.employeeId() == null) {
            department.setDepartmentHead(null);
            return mapToResponse(departmentRepository.save(department));
        }

        EmployeeProfile employee = employeeProfileRepository.findById(request.employeeId())
                .orElseThrow(() ->
                        new ResourceNotFoundException("Employee not found")
                );

        boolean belongsToDepartment = employee.getDepartments()
                .stream()
                .anyMatch(employeeDepartment ->
                        employeeDepartment.getId().equals(departmentId)
                );

        if (!belongsToDepartment) {
            throw new IllegalArgumentException(
                    "The selected employee does not belong to this department"
            );
        }

        department.setDepartmentHead(employee);
        Department saved = departmentRepository.save(department);

        notificationService.notifyAssignment(
                employee.getUser(),
                null,
                NotificationType.DEPARTMENT_HEAD_ASSIGNED,
                "Department Head",
                saved.getDepartmentName(),
                "DEPARTMENT",
                saved.getId(),
                null
        );

        return mapToResponse(saved);
    }

    private Department findDepartmentById(Long departmentId) {
        return departmentRepository.findById(departmentId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Department not found with ID: " + departmentId
                ));
    }

    private boolean hasAdminRole(Authentication authentication) {
        return authentication.getAuthorities().stream()
                .anyMatch(authority ->
                        authority.getAuthority().equals("ROLE_ADMIN")
                );
    }

    private String trimDescription(String description) {
        return description == null ? null : description.trim();
    }

    private DepartmentResponse mapToResponse(Department department) {
        EmployeeProfile departmentHead = department.getDepartmentHead();

        return new DepartmentResponse(
                department.getId(),
                department.getDepartmentName(),
                department.getDescription(),
                departmentHead == null ? null : departmentHead.getId(),
                departmentHead == null ? null : departmentHead.getFullName(),
                department.isActive(),
                department.getCreatedAt(),
                department.getUpdatedAt()
        );
    }
}