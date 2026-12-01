package com.project.taskflowback.service;

import com.project.taskflowback.dto.deliverable.*;
import com.project.taskflowback.exception.ResourceAlreadyExistsException;
import com.project.taskflowback.exception.ResourceNotFoundException;
import com.project.taskflowback.model.*;
import com.project.taskflowback.model.security.RoleName;
import com.project.taskflowback.model.security.User;
import com.project.taskflowback.repository.*;
import com.project.taskflowback.service.security.UserPrincipal;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class DeliverableService {

    private final DeliverableRepository deliverableRepository;
    private final ClientRepository clientRepository;
    private final CampaignRepository campaignRepository;
    private final ProjectRepository projectRepository;
    private final EmployeeProfileRepository employeeProfileRepository;
    private final UserRepository userRepository;
    private final HierarchyNodeService hierarchyNodeService;

    public DeliverableService(
            DeliverableRepository deliverableRepository,
            ClientRepository clientRepository,
            CampaignRepository campaignRepository,
            ProjectRepository projectRepository,
            EmployeeProfileRepository employeeProfileRepository,
            UserRepository userRepository,
            HierarchyNodeService hierarchyNodeService
    ) {
        this.deliverableRepository = deliverableRepository;
        this.clientRepository = clientRepository;
        this.campaignRepository = campaignRepository;
        this.projectRepository = projectRepository;
        this.employeeProfileRepository = employeeProfileRepository;
        this.userRepository = userRepository;
        this.hierarchyNodeService = hierarchyNodeService;
    }

    @Transactional
    public DeliverableResponse createDeliverable(
            DeliverableCreateRequest request,
            Authentication authentication
    ) {
        HierarchyNode parent = hierarchyNodeService.getNode(request.parentNodeId());

        if (!NodeType.DELIVERABLE.canBeChildOf(parent.getNodeType())) {
            throw new IllegalArgumentException(
                    "A DELIVERABLE cannot be created under a " + parent.getNodeType()
            );
        }

        Client client = findClientById(parent.getClientId());

        if (!client.isActive()) {
            throw new IllegalArgumentException(
                    "Cannot add deliverables to an inactive client"
            );
        }

        assertCanManageParentBranch(parent, client, authentication);
        validateDates(request.startDate(), request.dueDate());

        String name = request.name().trim();

        if (deliverableRepository.existsByNode_Parent_IdAndNameIgnoreCase(parent.getId(), name)) {
            throw new ResourceAlreadyExistsException(
                    "A deliverable named '" + name + "' already exists here"
            );
        }

        EmployeeProfile manager = resolveDeliverableManager(request.managerId());
        User createdBy = getAuthenticatedUser(authentication);

        HierarchyNode node = hierarchyNodeService.createChildNode(
                NodeType.DELIVERABLE,
                parent.getId()
        );

        Deliverable deliverable = new Deliverable();
        deliverable.setNode(node);
        deliverable.setName(name);
        deliverable.setDescription(trimOrNull(request.description()));
        deliverable.setStartDate(request.startDate());
        deliverable.setDueDate(request.dueDate());
        deliverable.setManager(manager);
        deliverable.setCreatedBy(createdBy);

        return mapToResponse(deliverableRepository.save(deliverable), client.getClientName());
    }

    @Transactional(readOnly = true)
    public List<DeliverableResponse> getDeliverables(
            Long parentNodeId,
            Long clientId,
            Authentication authentication
    ) {
        List<Deliverable> deliverables;

        if (getUserRoles(authentication).contains(RoleName.ROLE_ADMIN)) {
            deliverables = deliverableRepository.findAllForAdmin(parentNodeId, clientId);
        } else {
            deliverables = deliverableRepository.findVisibleTo(
                    getCurrentProfile(authentication).getId(),
                    parentNodeId,
                    clientId
            );
        }

        if (deliverables.isEmpty()) {
            return List.of();
        }

        Set<Long> clientIds = deliverables.stream()
                .map(d -> d.getNode().getClientId())
                .collect(Collectors.toSet());

        Map<Long, String> clientNamesById = clientRepository.findAllById(clientIds).stream()
                .collect(Collectors.toMap(Client::getId, Client::getClientName));

        return deliverables.stream()
                .map(d -> mapToResponse(
                        d,
                        clientNamesById.getOrDefault(d.getNode().getClientId(), "")
                ))
                .toList();
    }

    @Transactional(readOnly = true)
    public DeliverableResponse getDeliverableById(
            Long deliverableId,
            Authentication authentication
    ) {
        Deliverable deliverable = findDeliverableById(deliverableId);
        Client client = findClientById(deliverable.getNode().getClientId());

        assertCanView(deliverable, client, authentication);

        return mapToResponse(deliverable, client.getClientName());
    }

    @Transactional
    public DeliverableResponse updateDeliverable(
            Long deliverableId,
            DeliverableUpdateRequest request,
            Authentication authentication
    ) {
        Deliverable deliverable = findDeliverableById(deliverableId);
        Client client = findClientById(deliverable.getNode().getClientId());

        assertCanManageParentBranch(deliverable.getNode().getParent(), client, authentication);
        validateDates(request.startDate(), request.dueDate());

        String name = request.name().trim();

        if (deliverableRepository.existsByNode_Parent_IdAndNameIgnoreCaseAndIdNot(
                deliverable.getNode().getParent().getId(),
                name,
                deliverableId
        )) {
            throw new ResourceAlreadyExistsException(
                    "A deliverable named '" + name + "' already exists here"
            );
        }

        deliverable.setName(name);
        deliverable.setDescription(trimOrNull(request.description()));
        deliverable.setStartDate(request.startDate());
        deliverable.setDueDate(request.dueDate());

        return mapToResponse(deliverableRepository.save(deliverable), client.getClientName());
    }

    @Transactional
    public DeliverableResponse updateDeliverableStatus(
            Long deliverableId,
            DeliverableStatusRequest request,
            Authentication authentication
    ) {
        Deliverable deliverable = findDeliverableById(deliverableId);
        Client client = findClientById(deliverable.getNode().getClientId());

        // Allowed for Admin, Client/Campaign/Project Manager, or the Deliverable's own Manager.
        assertCanView(deliverable, client, authentication);

        deliverable.setStatus(request.status());

        return mapToResponse(deliverableRepository.save(deliverable), client.getClientName());
    }

    @Transactional
    public DeliverableResponse reassignDeliverableManager(
            Long deliverableId,
            DeliverableManagerAssignmentRequest request,
            Authentication authentication
    ) {
        Deliverable deliverable = findDeliverableById(deliverableId);
        Client client = findClientById(deliverable.getNode().getClientId());

        assertCanManageParentBranch(deliverable.getNode().getParent(), client, authentication);

        EmployeeProfile newManager = resolveDeliverableManager(request.managerProfileId());

        if (deliverable.getManager().getId().equals(newManager.getId())) {
            throw new IllegalArgumentException(
                    "This employee is already assigned to the deliverable."
            );
        }

        deliverable.setManager(newManager);

        return mapToResponse(deliverableRepository.save(deliverable), client.getClientName());
    }

    // HELPER METHODS

    private Deliverable findDeliverableById(Long deliverableId) {
        return deliverableRepository.findById(deliverableId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Deliverable not found with ID: " + deliverableId
                ));
    }

    private Client findClientById(Long clientId) {
        return clientRepository.findById(clientId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Client not found with ID: " + clientId
                ));
    }

    private void assertCanManageParentBranch(
            HierarchyNode parentNode,
            Client client,
            Authentication authentication
    ) {
        if (getUserRoles(authentication).contains(RoleName.ROLE_ADMIN)) {
            return;
        }

        Long profileId = getCurrentProfile(authentication).getId();

        if (!canManageBranch(parentNode, client, profileId)) {
            throw new AccessDeniedException(
                    "You do not have permission to manage deliverables in this hierarchy branch"
            );
        }
    }

    private void assertCanView(
            Deliverable deliverable,
            Client client,
            Authentication authentication
    ) {
        if (getUserRoles(authentication).contains(RoleName.ROLE_ADMIN)) {
            return;
        }

        Long profileId = getCurrentProfile(authentication).getId();

        boolean isDeliverableManager = deliverable.getManager().getId().equals(profileId);
        boolean canManageParent = canManageBranch(deliverable.getNode().getParent(), client, profileId);

        if (!isDeliverableManager && !canManageParent) {
            throw new AccessDeniedException(
                    "You do not have permission to access this deliverable"
            );
        }
    }

    private boolean canManageBranch(
            HierarchyNode parentNode,
            Client client,
            Long profileId
    ) {
        if (client.getManager().getId().equals(profileId)) {
            return true;
        }

        HierarchyNode cursor = parentNode;
        while (cursor != null) {
            if (cursor.getNodeType() == NodeType.CAMPAIGN
                    && campaignRepository.findById(cursor.getId())
                    .map(c -> c.getManager().getId().equals(profileId))
                    .orElse(false)) {
                return true;
            }
            if (cursor.getNodeType() == NodeType.PROJECT
                    && projectRepository.findById(cursor.getId())
                    .map(p -> p.getManager().getId().equals(profileId))
                    .orElse(false)) {
                return true;
            }
            cursor = cursor.getParent();
        }
        return false;
    }

    private EmployeeProfile resolveDeliverableManager(Long profileId) {
        EmployeeProfile profile = employeeProfileRepository.findById(profileId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Employee not found with ID: " + profileId
                ));

        if (!profile.getUser().isEnabled()) {
            throw new IllegalArgumentException(
                    "The selected employee has a disabled account"
            );
        }

        boolean allowed = profile.getUser().getRoles().stream()
                .anyMatch(role ->
                        role.getRoleName() == RoleName.ROLE_MANAGER
                                || role.getRoleName() == RoleName.ROLE_TEAM_LEAD
                );

        if (!allowed) {
            throw new IllegalArgumentException(
                    "The deliverable manager must be a Manager or Team Lead"
            );
        }

        return profile;
    }

    private void validateDates(LocalDate start, LocalDate due) {
        if (start != null && due != null && due.isBefore(start)) {
            throw new IllegalArgumentException(
                    "Due date cannot be before start date"
            );
        }
    }

    private EmployeeProfile getCurrentProfile(Authentication authentication) {
        return employeeProfileRepository
                .findByUser_Id(getPrincipal(authentication).getId())
                .orElseThrow(() -> new AccessDeniedException("Employee profile not found"));
    }

    private User getAuthenticatedUser(Authentication authentication) {
        return userRepository.findById(getPrincipal(authentication).getId())
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Authenticated user not found"
                ));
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
                .map(authority -> RoleName.valueOf(authority.getAuthority()))
                .collect(Collectors.toSet());
    }

    private String trimOrNull(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.trim();
    }

    private DeliverableResponse mapToResponse(Deliverable deliverable, String clientName) {
        HierarchyNode node = deliverable.getNode();
        HierarchyNode parent = node.getParent();
        EmployeeProfile manager = deliverable.getManager();
        User createdBy = deliverable.getCreatedBy();

        return new DeliverableResponse(
                deliverable.getId(),
                parent.getId(),
                parent.getNodeType(),
                node.getClientId(),
                clientName,
                deliverable.getName(),
                deliverable.getDescription(),
                deliverable.getStatus(),
                deliverable.getStartDate(),
                deliverable.getDueDate(),
                manager.getId(),
                manager.getFullName(),
                createdBy.getId(),
                createdBy.getUsername(),
                deliverable.getCreatedAt(),
                deliverable.getUpdatedAt()
        );
    }
}