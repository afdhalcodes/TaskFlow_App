package com.project.taskflowback.controller;

import com.project.taskflowback.dto.client.*;
import com.project.taskflowback.service.ClientService;

import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/clients")
public class ClientController {

    private final ClientService clientService;

    public ClientController(ClientService clientService) {
        this.clientService = clientService;
    }

    // CREATE CLIENT
    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER')")
    public ResponseEntity<ClientResponse> createClient(
            @Valid @RequestBody ClientCreateRequest request,
            Authentication authentication
    ) {

        ClientResponse response =
                clientService.createClient(request, authentication);

        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    // GET ALL CLIENTS
    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER')")
    public ResponseEntity<List<ClientResponse>> getAllClients(
            Authentication authentication
    ) {

        return ResponseEntity.ok(
                clientService.getAllClients(authentication)
        );
    }

    // GET CLIENT BY ID
    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER')")
    public ResponseEntity<ClientResponse> getClientById(
            @PathVariable Long id,
            Authentication authentication
    ) {

        return ResponseEntity.ok(
                clientService.getClientById(id, authentication)
        );
    }

    // UPDATE CLIENT DETAILS
    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER')")
    public ResponseEntity<ClientResponse> updateClient(
            @PathVariable Long id,
            @Valid @RequestBody ClientUpdateRequest request,
            Authentication authentication
    ) {

        return ResponseEntity.ok(
                clientService.updateClient(id, request, authentication)
        );
    }

    @GetMapping("/managers")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER')")
    public ResponseEntity<List<ClientManagerOptionResponse>> getEligibleManagers(
            Authentication authentication
    ) {
        return ResponseEntity.ok(clientService.getEligibleManagers(authentication));
    }
    

    // UPDATE CLIENT STATUS
    @PatchMapping("/{id}/status")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<ClientResponse> updateClientStatus(
            @PathVariable Long id,
            @Valid @RequestBody ClientStatusRequest request,
            Authentication authentication
    ) {

        return ResponseEntity.ok(
                clientService.updateClientStatus(id, request, authentication)
        );
    }

    // ASSIGN / REASSIGN CLIENT MANAGER (Admin, or the client's current Manager)
    @PatchMapping("/{id}/manager")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER')")
    public ResponseEntity<ClientResponse> reassignClientManager(
            @PathVariable Long id,
            @Valid @RequestBody ClientManagerAssignmentRequest request,
            Authentication authentication
    ) {
        return ResponseEntity.ok(
                clientService.reassignClientManager(
                        id,
                        request,
                        authentication
                )
        );
    }
}
