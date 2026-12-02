package com.project.taskflowback.controller;

import com.project.taskflowback.dto.employee.*;
import com.project.taskflowback.model.security.RoleName;
import com.project.taskflowback.service.EmployeeProvisioningService;
import com.project.taskflowback.service.EmployeeService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/employees")
public class EmployeeController {

    private final EmployeeProvisioningService employeeProvisioningService;
    private final EmployeeService employeeService;

    public EmployeeController(
            EmployeeProvisioningService employeeProvisioningService,
            EmployeeService employeeService
    ) {
        this.employeeProvisioningService = employeeProvisioningService;
        this.employeeService = employeeService;
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<EmployeeCreateResponse> createEmployee(
            @Valid @RequestBody EmployeeCreateRequest request
    ) {
        EmployeeCreateResponse response =
                employeeProvisioningService.createEmployee(request);

        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(response);
    }

    @GetMapping
    public ResponseEntity<List<EmployeeResponse>> getAllEmployees(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) RoleName role,
            @RequestParam(required = false) Long departmentId,
            @RequestParam(required = false) Boolean enabled,
            @RequestParam(required = false) Long reportsToId,
            Authentication authentication
    ) {
        List<EmployeeResponse> employees = employeeService.getAllEmployees(
                search, role, departmentId, enabled, reportsToId, authentication
        );

        return ResponseEntity.ok(employees);
    }

    @GetMapping("/me")
    public ResponseEntity<EmployeeResponse> getMyProfile(
            Authentication authentication
    ) {
        return ResponseEntity.ok(employeeService.getMyProfile(authentication));
    }

    @GetMapping("/assignable-leads")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TEAM_LEAD')")
    public ResponseEntity<List<EmployeeResponse>> getAssignableLeads() {
        return ResponseEntity.ok(employeeService.getAssignableLeads());
    }

    @GetMapping("/{id}")
    public ResponseEntity<EmployeeResponse> getEmployeeById(
            @PathVariable Long id,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                employeeService.getEmployeeById(id, authentication)
        );
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<EmployeeResponse> updateEmployee(
            @PathVariable Long id,
            @Valid @RequestBody EmployeeUpdateRequest request,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                employeeService.updateEmployee(id, request, authentication)
        );
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<EmployeeResponse> updateEmployeeStatus(
            @PathVariable Long id,
            @Valid @RequestBody EmployeeStatusRequest request,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                employeeService.updateEmployeeStatus(id, request, authentication)
        );
    }
}