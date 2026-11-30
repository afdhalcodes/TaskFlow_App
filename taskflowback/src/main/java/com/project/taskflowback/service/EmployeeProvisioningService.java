package com.project.taskflowback.service;

import com.project.taskflowback.dto.employee.EmployeeCreateRequest;
import com.project.taskflowback.dto.employee.EmployeeCreateResponse;
import com.project.taskflowback.dto.employee.EmployeeResponse;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.mail.MailException;
import org.springframework.stereotype.Service;

@Service
public class EmployeeProvisioningService {

    private static final Logger logger =
            LoggerFactory.getLogger(EmployeeProvisioningService.class);

    private final EmployeeService employeeService;
    private final EmployeeEmailService employeeEmailService;

    public EmployeeProvisioningService(
            EmployeeService employeeService,
            EmployeeEmailService employeeEmailService
    ) {
        this.employeeService = employeeService;
        this.employeeEmailService = employeeEmailService;
    }

    public EmployeeCreateResponse createEmployee(
            EmployeeCreateRequest request
    ) {

        // EmployeeService transaction commits before returning.
        EmployeeService.EmployeeCreationResult result =
                employeeService.createEmployee(request);

        EmployeeResponse employee = result.employee();

        try {
            employeeEmailService.sendTemporaryPassword(
                    employee.fullName(),
                    employee.email(),
                    employee.username(),
                    result.temporaryPassword()
            );

            return new EmployeeCreateResponse(
                    employee,
                    true,
                    "Employee created successfully. Login credentials sent to the employee's email."
            );
        } catch (MailException exception) {

            logger.error(
                    "Failed to send temporary password email for employee ID: {}",
                    employee.employeeId(),
                    exception
            );

            return new EmployeeCreateResponse(
                    employee,
                    false,
                    "Employee created successfully, but the credentials email could not be delivered."
            );
        }
    }
}
