package com.project.taskflowback.controller;

import com.project.taskflowback.dto.employee.EmployeeCreateRequest;
import com.project.taskflowback.dto.employee.EmployeeCreateResponse;
import com.project.taskflowback.dto.employee.EmployeeResponse;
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
            Authentication authentication
    ) {

        List<EmployeeResponse> employees =
                employeeService.getAllEmployees(authentication);

        return ResponseEntity.ok(employees);
    }

    @GetMapping("/{id}")
    public ResponseEntity<EmployeeResponse> getEmployeeById(
            @PathVariable Long id,
            Authentication authentication
    ) {

        EmployeeResponse response =
                employeeService.getEmployeeById(id, authentication);

        return ResponseEntity.ok(response);
    }
}
