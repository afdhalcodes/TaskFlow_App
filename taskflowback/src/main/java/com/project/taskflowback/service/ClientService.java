package com.project.taskflowback.service;

import com.project.taskflowback.dto.client.*;
import com.project.taskflowback.exception.ResourceAlreadyExistsException;
import com.project.taskflowback.exception.ResourceNotFoundException;
import com.project.taskflowback.model.Client;
import com.project.taskflowback.model.EmployeeProfile;
import com.project.taskflowback.model.HierarchyNode;
import com.project.taskflowback.model.security.RoleName;
import com.project.taskflowback.model.security.User;
import com.project.taskflowback.repository.ClientRepository;
import com.project.taskflowback.repository.EmployeeProfileRepository;
import com.project.taskflowback.repository.UserRepository;
import com.project.taskflowback.service.security.UserPrincipal;
import org.springframework.data.domain.Sort;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Comparator;
import java.util.List;
import java.util.Set;
import java.util.Locale;
import java.util.stream.Collectors;

@Service
public class ClientService {

    private final ClientRepository clientRepository;
    private final EmployeeProfileRepository employeeProfileRepository;
    private final UserRepository userRepository;
    private final HierarchyNodeService hierarchyNodeService;

    public ClientService(
            ClientRepository clientRepository,
            EmployeeProfileRepository employeeProfileRepository,
            UserRepository userRepository,
            HierarchyNodeService hierarchyNodeService
    ) {
        this.clientRepository = clientRepository;
        this.employeeProfileRepository = employeeProfileRepository;
        this.userRepository = userRepository;
        this.hierarchyNodeService = hierarchyNodeService;
    }

    @Transactional
    public ClientResponse createClient(
            ClientCreateRequest request,
            Authentication authentication
    ) {

        Set<RoleName> userRoles = getUserRoles(authentication);

        // Only Admin and Manager can create clients.
        if (!hasAdminOrManagerRole(userRoles)) {
            throw new AccessDeniedException(
                    "You do not have permission to create clients"
            );
        }

        String clientName = request.clientName().trim();

        // Check duplicate client name.
        if (clientRepository.existsByClientNameIgnoreCase(clientName)) {
            throw new ResourceAlreadyExistsException(
                    "Client already exists: " + clientName
            );
        }

        // Resolve and validate the assigned Manager.
        EmployeeProfile manager = resolveManager(request.managerId());

        // Get the currently authenticated user.
        User createdBy = getAuthenticatedUser(authentication);

        // Every client is the root node of its own hierarchy.
        HierarchyNode node = hierarchyNodeService.createClientNode();

        Client client = new Client();

        client.setNode(node);
        client.setClientName(clientName);
        client.setContactPerson(request.contactPerson().trim());
        client.setEmail(normalizeEmail(request.email()));
        client.setPhone(trimOrNull(request.phone()));
        client.setAddress(trimOrNull(request.address()));
        client.setDescription(trimOrNull(request.description()));

        client.setManager(manager);
        client.setCreatedBy(createdBy);
        client.setActive(true);

        Client savedClient = clientRepository.save(client);

        return mapToResponse(savedClient);
    }

    @Transactional(readOnly = true)
    public List<ClientResponse> getAllClients(
            Authentication authentication
    ) {

        Set<RoleName> userRoles = getUserRoles(authentication);

        // Only Admin and Manager can view clients.
        if (!hasAdminOrManagerRole(userRoles)) {
            throw new AccessDeniedException(
                    "You do not have permission to view clients"
            );
        }

        return clientRepository.findAll(
                        Sort.by(Sort.Direction.ASC, "clientName")
                )
                .stream()
                .map(this::mapToResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public ClientResponse getClientById(
            Long clientId,
            Authentication authentication
    ) {

        Set<RoleName> userRoles = getUserRoles(authentication);

        if (!hasAdminOrManagerRole(userRoles)) {
            throw new AccessDeniedException(
                    "You do not have permission to view clients"
            );
        }

        Client client = findClientById(clientId);

        return mapToResponse(client);
    }

    @Transactional(readOnly = true)
    public List<ClientManagerOptionResponse> getEligibleManagers(Authentication authentication) {
        Set<RoleName> userRoles = getUserRoles(authentication);
        if (!hasAdminOrManagerRole(userRoles)) {
            throw new AccessDeniedException(
                    "You do not have permission to view client managers"
            );
        }

        return employeeProfileRepository
                .findDistinctByUser_Roles_RoleNameIn(Set.of(RoleName.ROLE_MANAGER))
                .stream()
                .filter(emp -> emp.getUser().isEnabled())
                .sorted(Comparator.comparing(
                        EmployeeProfile::getFullName,
                        String.CASE_INSENSITIVE_ORDER
                ))
                .map(emp -> new ClientManagerOptionResponse(
                        emp.getId(),
                        emp.getFullName(),
                        emp.getEmployeeCode(),
                        emp.getDesignation()
                ))
                .toList();
    }


    @Transactional
    public ClientResponse updateClient(
            Long clientId,
            ClientUpdateRequest request,
            Authentication authentication
    ) {

        Client client = findClientById(clientId);

        Set<RoleName> userRoles = getUserRoles(authentication);

        // Admin can update any client.
        if (!userRoles.contains(RoleName.ROLE_ADMIN)) {

            // Non-admin users must be Managers.
            if (!userRoles.contains(RoleName.ROLE_MANAGER)) {
                throw new AccessDeniedException(
                        "You do not have permission to update clients"
                );
            }

            // Only the assigned Manager can update this client.
            EmployeeProfile currentManager =
                    employeeProfileRepository.findByUser_Id(
                            getPrincipal(authentication).getId()
                    ).orElseThrow(() ->
                            new AccessDeniedException(
                                    "Manager profile not found"
                            )
                    );

            if (!client.getManager().getId().equals(currentManager.getId())) {
                throw new AccessDeniedException(
                        "You can only update clients assigned to you"
                );
            }
        }

        String clientName = request.clientName().trim();

        // Prevent duplicate names, excluding the current client.
        if (clientRepository.existsByClientNameIgnoreCaseAndIdNot(
                clientName,
                clientId
        )) {
            throw new ResourceAlreadyExistsException(
                    "Client already exists: " + clientName
            );
        }

        client.setClientName(clientName);
        client.setContactPerson(request.contactPerson().trim());
        client.setEmail(normalizeEmail(request.email()));
        client.setPhone(trimOrNull(request.phone()));
        client.setAddress(trimOrNull(request.address()));
        client.setDescription(trimOrNull(request.description()));

        Client updatedClient = clientRepository.save(client);

        return mapToResponse(updatedClient);
    }

    @Transactional
    public ClientResponse updateClientStatus(
            Long clientId,
            ClientStatusRequest request,
            Authentication authentication
    ) {

        Set<RoleName> userRoles = getUserRoles(authentication);

        // Only Admin can activate or deactivate clients.
        if (!userRoles.contains(RoleName.ROLE_ADMIN)) {
            throw new AccessDeniedException(
                    "Only Admin can change client status"
            );
        }

        Client client = findClientById(clientId);

        client.setActive(request.active());

        Client updatedClient = clientRepository.save(client);

        return mapToResponse(updatedClient);
    }

    @Transactional
    public ClientResponse reassignClientManager(
            Long clientId,
            ClientManagerAssignmentRequest request,
            Authentication authentication
    ) {
        Set<RoleName> userRoles = getUserRoles(authentication);

        // Find the existing client.
        Client client = findClientById(clientId);

        // Admin can reassign any client. A Manager can only hand over
        // a client that is currently assigned to them.
        if (!userRoles.contains(RoleName.ROLE_ADMIN)) {

            if (!userRoles.contains(RoleName.ROLE_MANAGER)) {
                throw new AccessDeniedException(
                        "Only Admin or Manager can reassign a client."
                );
            }

            EmployeeProfile currentManager =
                    employeeProfileRepository.findByUser_Id(
                            getPrincipal(authentication).getId()
                    ).orElseThrow(() ->
                            new AccessDeniedException(
                                    "Manager profile not found"
                            )
                    );

            if (!client.getManager().getId().equals(currentManager.getId())) {
                throw new AccessDeniedException(
                        "You can only reassign clients assigned to you"
                );
            }
        }

        // Validate the new manager and retrieve their employee profile.
        EmployeeProfile newManager = resolveManager(
                request.managerProfileId()
        );

        if (client.getManager().getId().equals(newManager.getId())) {
            throw new IllegalArgumentException(
                    "This manager is already assigned to the client."
            );
        }

        // Update only the assigned manager.
        client.setManager(newManager);

        Client updatedClient = clientRepository.save(client);

        return mapToResponse(updatedClient);
    }

    // HELPER METHODS

    private Client findClientById(Long clientId) {

        return clientRepository.findById(clientId)
                .orElseThrow(() ->
                        new ResourceNotFoundException(
                                "Client not found with ID: " + clientId
                        )
                );
    }

    private EmployeeProfile resolveManager(Long managerId) {

        EmployeeProfile manager = employeeProfileRepository.findById(managerId)
                .orElseThrow(() ->
                        new ResourceNotFoundException(
                                "Manager not found with ID: " + managerId
                        )
                );

        // The selected Manager must have an enabled account.
        if (!manager.getUser().isEnabled()) {
            throw new IllegalArgumentException(
                    "The selected Manager has a disabled account"
            );
        }

        // The selected employee must have ROLE_MANAGER.
        boolean isManager = manager.getUser().getRoles()
                .stream()
                .anyMatch(role ->
                        role.getRoleName() == RoleName.ROLE_MANAGER
                );

        if (!isManager) {
            throw new IllegalArgumentException(
                    "The selected employee does not have the Manager role"
            );
        }

        return manager;
    }

    private User getAuthenticatedUser(Authentication authentication) {

        Long userId = getPrincipal(authentication).getId();

        return userRepository.findById(userId)
                .orElseThrow(() ->
                        new ResourceNotFoundException(
                                "Authenticated user not found"
                        )
                );
    }

    private UserPrincipal getPrincipal(Authentication authentication) {

        if (authentication == null
                || !(authentication.getPrincipal() instanceof UserPrincipal principal)) {

            throw new AccessDeniedException(
                    "Authenticated user information is unavailable"
            );
        }

        return principal;
    }

    private Set<RoleName> getUserRoles(Authentication authentication) {

        return getPrincipal(authentication)
                .getAuthorities()
                .stream()
                .map(authority ->
                        RoleName.valueOf(authority.getAuthority())
                )
                .collect(Collectors.toSet());
    }

    private boolean hasAdminOrManagerRole(Set<RoleName> roles) {

        return roles.contains(RoleName.ROLE_ADMIN)
                || roles.contains(RoleName.ROLE_MANAGER);
    }

    private String normalizeEmail(String email) {

        if (email == null || email.isBlank()) {
            return null;
        }

        return email.trim().toLowerCase(Locale.ROOT);
    }

    private String trimOrNull(String value) {

        if (value == null || value.isBlank()) {
            return null;
        }

        return value.trim();
    }

    private ClientResponse mapToResponse(Client client) {

        EmployeeProfile manager = client.getManager();
        User createdBy = client.getCreatedBy();

        return new ClientResponse(
                client.getId(),
                client.getClientName(),
                client.getContactPerson(),
                client.getEmail(),
                client.getPhone(),
                client.getAddress(),
                client.getDescription(),
                manager.getId(),
                manager.getFullName(),
                createdBy.getId(),
                createdBy.getUsername(),
                client.isActive(),
                client.getCreatedAt(),
                client.getUpdatedAt()
        );
    }
}
