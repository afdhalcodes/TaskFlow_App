package com.project.taskflowback.service;

import com.project.taskflowback.dto.deliverable.*;
import com.project.taskflowback.exception.ResourceAlreadyExistsException;
import com.project.taskflowback.exception.ResourceNotFoundException;
import com.project.taskflowback.model.*;
import com.project.taskflowback.model.security.RoleName;
import com.project.taskflowback.model.security.User;
import com.project.taskflowback.repository.*;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class DeliverableService {

    private final DeliverableRepository deliverableRepository;
    private final ClientRepository clientRepository;
    private final TaskRepository taskRepository;
    private final EmployeeProfileRepository employeeProfileRepository;
    private final HierarchyNodeService hierarchyNodeService;
    private final HierarchyAccessService accessService;
    private final NotificationService notificationService;

    public DeliverableService(
            DeliverableRepository deliverableRepository,
            ClientRepository clientRepository,
            TaskRepository taskRepository,
            EmployeeProfileRepository employeeProfileRepository,
            HierarchyNodeService hierarchyNodeService,
            HierarchyAccessService accessService,
            NotificationService notificationService
    ) {
        this.deliverableRepository = deliverableRepository;
        this.clientRepository = clientRepository;
        this.taskRepository = taskRepository;
        this.employeeProfileRepository = employeeProfileRepository;
        this.hierarchyNodeService = hierarchyNodeService;
        this.accessService = accessService;
        this.notificationService = notificationService;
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

        Client client = accessService.findClientById(parent.getClientId());
        accessService.assertClientActive(client);
        accessService.assertCanManageBranch(parent, authentication);
        validateDates(request.startDate(), request.dueDate());

        String name = request.name().trim();

        if (deliverableRepository.existsByNode_Parent_IdAndNameIgnoreCase(parent.getId(), name)) {
            throw new ResourceAlreadyExistsException(
                    "A deliverable named '" + name + "' already exists here"
            );
        }

        Set<RoleName> callerRoles = accessService.getUserRoles(authentication);
        boolean isTeamLeadOnly = callerRoles.contains(RoleName.ROLE_TEAM_LEAD)
                && !callerRoles.contains(RoleName.ROLE_ADMIN)
                && !callerRoles.contains(RoleName.ROLE_MANAGER);

        EmployeeProfile manager = isTeamLeadOnly
                ? accessService.getCurrentProfile(authentication)
                : resolveDeliverableManager(request.managerId());
        User createdBy = accessService.getAuthenticatedUser(authentication);

        HierarchyNode node = hierarchyNodeService.createChildNode(
                NodeType.DELIVERABLE,
                parent.getId()
        );

        Deliverable deliverable = new Deliverable();
        deliverable.setNode(node);
        deliverable.setName(name);
        deliverable.setDescription(accessService.trimOrNull(request.description()));
        deliverable.setStartDate(request.startDate());
        deliverable.setDueDate(request.dueDate());
        deliverable.setManager(manager);
        deliverable.setCreatedBy(createdBy);

        Deliverable saved = deliverableRepository.save(deliverable);

        notificationService.notifyAssignment(
                manager.getUser(),
                createdBy,
                NotificationType.DELIVERABLE_ASSIGNED,
                "Deliverable",
                saved.getName(),
                "DELIVERABLE",
                saved.getId(),
                null
        );

        return mapToResponse(saved, client.getClientName());
    }

    @Transactional(readOnly = true)
    public List<DeliverableResponse> getDeliverables(
            Long parentNodeId,
            Long clientId,
            Authentication authentication
    ) {
        List<Deliverable> all = deliverableRepository.findAllForAdmin(parentNodeId, clientId);
        if (all.isEmpty()) {
            return List.of();
        }

        List<Deliverable> visible;
        if (accessService.isAdmin(authentication)) {
            visible = all;
        } else {
            visible = filterVisibleDeliverables(all, parentNodeId, clientId, authentication);
        }

        if (visible.isEmpty()) {
            return List.of();
        }

        Set<Long> clientIds = visible.stream()
                .map(d -> d.getNode().getClientId())
                .collect(Collectors.toSet());

        Map<Long, String> clientNamesById = clientRepository.findAllById(clientIds).stream()
                .collect(Collectors.toMap(Client::getId, Client::getClientName));

        return visible.stream()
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
        Client client = accessService.findClientById(deliverable.getNode().getClientId());

        if (!accessService.isAdmin(authentication)) {
            List<Deliverable> check = filterVisibleDeliverables(
                    List.of(deliverable),
                    null,
                    null,
                    authentication
            );
            if (check.isEmpty()) {
                throw new AccessDeniedException(
                        "You do not have permission to access this deliverable"
                );
            }
        }

        return mapToResponse(deliverable, client.getClientName());
    }

    @Transactional
    public DeliverableResponse updateDeliverable(
            Long deliverableId,
            DeliverableUpdateRequest request,
            Authentication authentication
    ) {
        Deliverable deliverable = findDeliverableById(deliverableId);
        Client client = accessService.findClientById(deliverable.getNode().getClientId());

        assertCanEditDeliverable(deliverable, authentication);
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
        deliverable.setDescription(accessService.trimOrNull(request.description()));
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
        Client client = accessService.findClientById(deliverable.getNode().getClientId());

        if (!isCreator(deliverable, authentication)) {
            accessService.assertCanManageBranch(deliverable.getNode(), authentication);
        }

        DeliverableStatus prev = deliverable.getStatus();
        deliverable.setStatus(request.status());
        Deliverable saved = deliverableRepository.save(deliverable);

        if (prev != request.status()
                && (request.status() == DeliverableStatus.IN_REVIEW
                || request.status() == DeliverableStatus.COMPLETED)) {
            User actor = accessService.getAuthenticatedUser(authentication);
            notificationService.notifyNodeStatusChange(
                    saved.getManager().getUser(),
                    actor,
                    "Deliverable",
                    saved.getName(),
                    request.status().name(),
                    "DELIVERABLE",
                    saved.getId()
            );
        }

        return mapToResponse(saved, client.getClientName());
    }

    @Transactional
    public DeliverableResponse reassignDeliverableManager(
            Long deliverableId,
            DeliverableManagerAssignmentRequest request,
            Authentication authentication
    ) {
        Deliverable deliverable = findDeliverableById(deliverableId);
        Client client = accessService.findClientById(deliverable.getNode().getClientId());

        assertCanEditDeliverable(deliverable, authentication);

        EmployeeProfile newManager = resolveDeliverableManager(request.managerProfileId());

        if (deliverable.getManager().getId().equals(newManager.getId())) {
            throw new IllegalArgumentException(
                    "This employee is already assigned to the deliverable."
            );
        }

        deliverable.setManager(newManager);
        Deliverable saved = deliverableRepository.save(deliverable);

        User actor = accessService.getAuthenticatedUser(authentication);
        notificationService.notifyAssignment(
                newManager.getUser(),
                actor,
                NotificationType.DELIVERABLE_ASSIGNED,
                "Deliverable",
                saved.getName(),
                "DELIVERABLE",
                saved.getId(),
                null
        );

        return mapToResponse(saved, client.getClientName());
    }

    private boolean isCreator(Deliverable deliverable, Authentication authentication) {
        Long currentUserId = accessService.getPrincipal(authentication).getId();
        return deliverable.getCreatedBy().getId().equals(currentUserId);
    }

    private void assertCanEditDeliverable(
            Deliverable deliverable,
            Authentication authentication
    ) {
        if (accessService.isAdmin(authentication) || isCreator(deliverable, authentication)) {
            return;
        }
        accessService.assertCanManageBranch(deliverable.getNode().getParent(), authentication);
    }

    private List<Deliverable> filterVisibleDeliverables(
            List<Deliverable> candidates,
            Long parentNodeId,
            Long clientId,
            Authentication authentication
    ) {
        Long profileId = accessService.getCurrentProfile(authentication).getId();
        Long currentUserId = accessService.getPrincipal(authentication).getId();
        Set<RoleName> roles = accessService.getUserRoles(authentication);
        boolean isManagerOrLead = roles.contains(RoleName.ROLE_MANAGER)
                || roles.contains(RoleName.ROLE_TEAM_LEAD);

        Set<Long> taskMatchedDeliverableIds = new HashSet<>();

        List<Task> tasks = isManagerOrLead
                ? taskRepository.findAllFiltered(null, clientId, null, null)
                : taskRepository.findByAssignedTo_Id(profileId);

        for (Task task : tasks) {
            boolean matchesClient = clientId == null
                    || Objects.equals(task.getNode().getClientId(), clientId);
            if (!matchesClient) {
                continue;
            }
            boolean taskVisible = task.getAssignedTo().getId().equals(profileId)
                    || (isManagerOrLead && (task.getCreatedBy().getId().equals(currentUserId)
                    || accessService.isSubordinate(task.getAssignedTo(), profileId)));
            if (taskVisible) {
                taskMatchedDeliverableIds.addAll(
                        accessService.collectAncestorIdsIncludingSelf(task.getNode())
                );
            }
        }

        return candidates.stream()
                .filter(d -> parentNodeId == null
                        || d.getNode().getParent().getId().equals(parentNodeId))
                .filter(d -> taskMatchedDeliverableIds.contains(d.getId())
                        || d.getCreatedBy().getId().equals(currentUserId)
                        || (isManagerOrLead && (d.getManager().getId().equals(profileId)
                        || accessService.canManageBranch(d.getNode().getParent(), profileId))))
                .toList();
    }

    private Deliverable findDeliverableById(Long deliverableId) {
        return deliverableRepository.findById(deliverableId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Deliverable not found with ID: " + deliverableId
                ));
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