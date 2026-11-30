package com.project.taskflowback.controller;

import com.project.taskflowback.dto.department.DepartmentHeadRequest;
import com.project.taskflowback.dto.department.DepartmentRequest;
import com.project.taskflowback.dto.department.DepartmentResponse;
import com.project.taskflowback.dto.department.DepartmentStatusRequest;
import com.project.taskflowback.service.DepartmentService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/departments")
public class DepartmentController {

    private final DepartmentService departmentService;

    public DepartmentController(DepartmentService departmentService) {
        this.departmentService = departmentService;
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<DepartmentResponse> createDepartment(
            @Valid @RequestBody DepartmentRequest request
    ) {
        DepartmentResponse response =
                departmentService.createDepartment(request);

        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(response);
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TEAM_LEAD', 'EMPLOYEE')")
    public ResponseEntity<List<DepartmentResponse>> getAllDepartments(
            Authentication authentication
    ) {
        List<DepartmentResponse> response =
                departmentService.getAllDepartments(authentication);

        return ResponseEntity.ok(response);
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER', 'TEAM_LEAD', 'EMPLOYEE')")
    public ResponseEntity<DepartmentResponse> getDepartmentById(
            @PathVariable Long id,
            Authentication authentication
    ) {
        DepartmentResponse response =
                departmentService.getDepartmentById(id, authentication);

        return ResponseEntity.ok(response);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<DepartmentResponse> updateDepartment(
            @PathVariable Long id,
            @Valid @RequestBody DepartmentRequest request
    ) {
        DepartmentResponse response =
                departmentService.updateDepartment(id, request);

        return ResponseEntity.ok(response);
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<DepartmentResponse> updateDepartmentStatus(
            @PathVariable Long id,
            @RequestBody DepartmentStatusRequest request
    ) {
        DepartmentResponse response =
                departmentService.updateDepartmentStatus(id, request);

        return ResponseEntity.ok(response);
    }

    @PatchMapping("/{id}/head")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<DepartmentResponse> updateDepartmentHead(
            @PathVariable Long id,
            @RequestBody DepartmentHeadRequest request
    ) {
        DepartmentResponse response =
                departmentService.updateDepartmentHead(id, request);

        return ResponseEntity.ok(response);
    }
}
