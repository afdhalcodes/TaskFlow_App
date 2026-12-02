package com.project.taskflowback.service;

import com.project.taskflowback.dto.project.ProjectCreateRequest;
import com.project.taskflowback.dto.project.ProjectManagerAssignmentRequest;
import com.project.taskflowback.dto.project.ProjectResponse;
import com.project.taskflowback.dto.project.ProjectStatusRequest;
import com.project.taskflowback.dto.project.ProjectUpdateRequest;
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
public class ProjectService {

    private final ProjectRepository projectRepository;
    private final ClientRepository clientRepository;
    private final DeliverableRepository deliverableRepository;
    private final TaskRepository taskRepository;
    private final EmployeeProfileRepository employeeProfileRepository;
    private final HierarchyNodeService hierarchyNodeService;
    private final HierarchyAccessService accessService;
    private final NotificationService notificationService;

    public ProjectService(
            ProjectRepository projectRepository,
            ClientRepository clientRepository,
            DeliverableRepository deliverableRepository,
            TaskRepository taskRepository,
            EmployeeProfileRepository employeeProfileRepository,
            HierarchyNodeService hierarchyNodeService,
            HierarchyAccessService accessService,
            NotificationService notificationService
    ) {
        this.projectRepository = projectRepository;
        this.clientRepository = clientRepository;
        this.deliverableRepository = deliverableRepository;
        this.taskRepository = taskRepository;
        this.employeeProfileRepository = employeeProfileRepository;
        this.hierarchyNodeService = hierarchyNodeService;
        this.accessService = accessService;
        this.notificationService = notificationService;
    }

    @Transactional
    public ProjectResponse createProject(
            ProjectCreateRequest request,
            Authentication authentication
    ) {
        HierarchyNode parent = hierarchyNodeService.getNode(request.parentNodeId());

        if (!NodeType.PROJECT.canBeChildOf(parent.getNodeType())) {
            throw new IllegalArgumentException(
                    "A PROJECT cannot be created under a " + parent.getNodeType()
            );
        }

        Client client = accessService.findClientById(parent.getClientId());
        accessService.assertClientActive(client);
        accessService.assertCanManageBranch(parent, authentication);
        validateDates(request.startDate(), request.endDate());

        String name = request.name().trim();

        if (projectRepository.existsByNode_Parent_IdAndNameIgnoreCase(parent.getId(), name)) {
            throw new ResourceAlreadyExistsException(
                    "A project named '" + name + "' already exists here"
            );
        }

        Set<RoleName> callerRoles = accessService.getUserRoles(authentication);
        boolean isTeamLeadOnly = callerRoles.contains(RoleName.ROLE_TEAM_LEAD)
                && !callerRoles.contains(RoleName.ROLE_ADMIN)
                && !callerRoles.contains(RoleName.ROLE_MANAGER);

        EmployeeProfile manager = isTeamLeadOnly
                ? accessService.getCurrentProfile(authentication)
                : resolveProjectManager(request.managerId());
        User createdBy = accessService.getAuthenticatedUser(authentication);

        HierarchyNode node = hierarchyNodeService.createChildNode(
                NodeType.PROJECT, parent.getId()
        );

        Project project = new Project();
        project.setNode(node);
        project.setName(name);
        project.setDescription(accessService.trimOrNull(request.description()));
        project.setStartDate(request.startDate());
        project.setEndDate(request.endDate());
        project.setManager(manager);
        project.setCreatedBy(createdBy);

        Project saved = projectRepository.save(project);

        notificationService.notifyAssignment(
                manager.getUser(),
                createdBy,
                NotificationType.PROJECT_ASSIGNED,
                "Project",
                saved.getName(),
                "PROJECT",
                saved.getId(),
                null
        );

        return mapToResponse(saved, client.getClientName());
    }

    @Transactional(readOnly = true)
    public List<ProjectResponse> getProjects(
            Long clientId,
            Authentication authentication
    ) {
        List<Project> all = projectRepository.findAllForAdmin(clientId);
        if (all.isEmpty()) {
            return List.of();
        }

        List<Project> visible;
        if (accessService.isAdmin(authentication)) {
            visible = all;
        } else {
            visible = filterVisibleProjects(all, clientId, authentication);
        }

        if (visible.isEmpty()) {
            return List.of();
        }

        Set<Long> clientIds = visible.stream()
                .map(p -> p.getNode().getClientId())
                .collect(Collectors.toSet());
        Map<Long, String> clientNamesById = clientRepository.findAllById(clientIds).stream()
                .collect(Collectors.toMap(Client::getId, Client::getClientName));

        return visible.stream()
                .map(p -> mapToResponse(
                        p,
                        clientNamesById.getOrDefault(p.getNode().getClientId(), "")
                ))
                .toList();
    }

    @Transactional(readOnly = true)
    public ProjectResponse getProjectById(
            Long projectId,
            Authentication authentication
    ) {
        Project project = findProjectById(projectId);

        if (!accessService.isAdmin(authentication)) {
            List<Project> check = filterVisibleProjects(List.of(project), null, authentication);
            if (check.isEmpty()) {
                throw new AccessDeniedException(
                        "You do not have permission to view this project"
                );
            }
        }

        Client client = accessService.findClientById(project.getNode().getClientId());
        return mapToResponse(project, client.getClientName());
    }

    @Transactional
    public ProjectResponse updateProject(
            Long projectId,
            ProjectUpdateRequest request,
            Authentication authentication
    ) {
        Project project = findProjectById(projectId);
        assertCanEditProject(project, authentication);
        validateDates(request.startDate(), request.endDate());

        String name = request.name().trim();

        if (projectRepository.existsByNode_Parent_IdAndNameIgnoreCaseAndIdNot(
                project.getNode().getParent().getId(), name, projectId)) {
            throw new ResourceAlreadyExistsException(
                    "A project named '" + name + "' already exists here"
            );
        }

        project.setName(name);
        project.setDescription(accessService.trimOrNull(request.description()));
        project.setStartDate(request.startDate());
        project.setEndDate(request.endDate());

        Client client = accessService.findClientById(project.getNode().getClientId());
        return mapToResponse(projectRepository.save(project), client.getClientName());
    }

    @Transactional
    public ProjectResponse reassignProjectManager(
            Long projectId,
            ProjectManagerAssignmentRequest request,
            Authentication authentication
    ) {
        Project project = findProjectById(projectId);
        assertCanEditProject(project, authentication);

        EmployeeProfile newManager = resolveProjectManager(request.managerProfileId());

        if (project.getManager().getId().equals(newManager.getId())) {
            throw new IllegalArgumentException(
                    "This employee is already assigned to the project."
            );
        }

        project.setManager(newManager);
        Project saved = projectRepository.save(project);

        User actor = accessService.getAuthenticatedUser(authentication);
        notificationService.notifyAssignment(
                newManager.getUser(),
                actor,
                NotificationType.PROJECT_ASSIGNED,
                "Project",
                saved.getName(),
                "PROJECT",
                saved.getId(),
                null
        );

        Client client = accessService.findClientById(saved.getNode().getClientId());
        return mapToResponse(saved, client.getClientName());
    }

    @Transactional
    public ProjectResponse updateProjectStatus(
            Long projectId,
            ProjectStatusRequest request,
            Authentication authentication
    ) {
        Project project = findProjectById(projectId);
        if (!isCreator(project, authentication)) {
            accessService.assertCanManageBranch(project.getNode(), authentication);
        }

        ProjectStatus prev = project.getStatus();
        project.setStatus(request.status());
        Project saved = projectRepository.save(project);

        if (prev != request.status()
                && (request.status() == ProjectStatus.ON_HOLD
                || request.status() == ProjectStatus.COMPLETED
                || request.status() == ProjectStatus.CANCELLED)) {
            User actor = accessService.getAuthenticatedUser(authentication);
            notificationService.notifyNodeStatusChange(
                    saved.getManager().getUser(),
                    actor,
                    "Project",
                    saved.getName(),
                    request.status().name(),
                    "PROJECT",
                    saved.getId()
            );
        }

        Client client = accessService.findClientById(saved.getNode().getClientId());
        return mapToResponse(saved, client.getClientName());
    }

    private boolean isCreator(Project project, Authentication authentication) {
        Long currentUserId = accessService.getPrincipal(authentication).getId();
        return project.getCreatedBy().getId().equals(currentUserId);
    }

    private void assertCanEditProject(Project project, Authentication authentication) {
        if (accessService.isAdmin(authentication) || isCreator(project, authentication)) {
            return;
        }
        accessService.assertCanManageBranch(project.getNode().getParent(), authentication);
    }

    private List<Project> filterVisibleProjects(
            List<Project> candidates,
            Long clientId,
            Authentication authentication
    ) {
        Long profileId = accessService.getCurrentProfile(authentication).getId();
        Long currentUserId = accessService.getPrincipal(authentication).getId();
        Set<RoleName> roles = accessService.getUserRoles(authentication);
        boolean isManagerOrLead = roles.contains(RoleName.ROLE_MANAGER)
                || roles.contains(RoleName.ROLE_TEAM_LEAD);

        Set<Long> ancestorMatchedProjectIds = new HashSet<>();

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
                ancestorMatchedProjectIds.addAll(
                        accessService.collectAncestorIdsIncludingSelf(task.getNode())
                );
            }
        }

        if (isManagerOrLead) {
            for (Deliverable d : deliverableRepository.findAllForAdmin(null, clientId)) {
                if (d.getManager().getId().equals(profileId)
                        || d.getCreatedBy().getId().equals(currentUserId)) {
                    ancestorMatchedProjectIds.addAll(
                            accessService.collectAncestorIdsIncludingSelf(d.getNode())
                    );
                }
            }
        }

        return candidates.stream()
                .filter(p -> ancestorMatchedProjectIds.contains(p.getId())
                        || p.getCreatedBy().getId().equals(currentUserId)
                        || (isManagerOrLead && (p.getManager().getId().equals(profileId)
                        || accessService.canManageBranch(p.getNode().getParent(), profileId))))
                .toList();
    }

    private Project findProjectById(Long projectId) {
        return projectRepository.findById(projectId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Project not found with ID: " + projectId
                ));
    }

    private EmployeeProfile resolveProjectManager(Long profileId) {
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
                    "The project manager must be a Manager or Team Lead"
            );
        }

        return profile;
    }

    private void validateDates(LocalDate start, LocalDate end) {
        if (start != null && end != null && end.isBefore(start)) {
            throw new IllegalArgumentException(
                    "End date cannot be before start date"
            );
        }
    }

    private ProjectResponse mapToResponse(Project project, String clientName) {
        HierarchyNode node = project.getNode();
        HierarchyNode parent = node.getParent();
        EmployeeProfile manager = project.getManager();
        User createdBy = project.getCreatedBy();

        return new ProjectResponse(
                project.getId(),
                parent.getId(),
                parent.getNodeType(),
                node.getClientId(),
                clientName,
                project.getName(),
                project.getDescription(),
                project.getStatus(),
                project.getStartDate(),
                project.getEndDate(),
                manager.getId(),
                manager.getFullName(),
                createdBy.getId(),
                createdBy.getUsername(),
                project.getCreatedAt(),
                project.getUpdatedAt()
        );
    }
}