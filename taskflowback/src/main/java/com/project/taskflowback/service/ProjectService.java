package com.project.taskflowback.service;

import com.project.taskflowback.dto.project.ProjectCreateRequest;
import com.project.taskflowback.dto.project.ProjectManagerAssignmentRequest;
import com.project.taskflowback.dto.project.ProjectResponse;
import com.project.taskflowback.dto.project.ProjectStatusRequest;
import com.project.taskflowback.dto.project.ProjectUpdateRequest;
import com.project.taskflowback.exception.ResourceAlreadyExistsException;
import com.project.taskflowback.exception.ResourceNotFoundException;
import com.project.taskflowback.model.Client;
import com.project.taskflowback.model.EmployeeProfile;
import com.project.taskflowback.model.HierarchyNode;
import com.project.taskflowback.model.NodeType;
import com.project.taskflowback.model.Project;
import com.project.taskflowback.model.security.RoleName;
import com.project.taskflowback.model.security.User;
import com.project.taskflowback.repository.ClientRepository;
import com.project.taskflowback.repository.EmployeeProfileRepository;
import com.project.taskflowback.repository.ProjectRepository;
import com.project.taskflowback.repository.UserRepository;
import com.project.taskflowback.service.security.UserPrincipal;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class ProjectService {

    private final ProjectRepository projectRepository;
    private final ClientRepository clientRepository;
    private final EmployeeProfileRepository employeeProfileRepository;
    private final UserRepository userRepository;
    private final HierarchyNodeService hierarchyNodeService;

    public ProjectService(
            ProjectRepository projectRepository,
            ClientRepository clientRepository,
            EmployeeProfileRepository employeeProfileRepository,
            UserRepository userRepository,
            HierarchyNodeService hierarchyNodeService
    ) {
        this.projectRepository = projectRepository;
        this.clientRepository = clientRepository;
        this.employeeProfileRepository = employeeProfileRepository;
        this.userRepository = userRepository;
        this.hierarchyNodeService = hierarchyNodeService;
    }

    @Transactional
    public ProjectResponse createProject(
            ProjectCreateRequest request,
            Authentication authentication
    ) {

        HierarchyNode parent = hierarchyNodeService.getNode(request.parentNodeId());

        // Fails here if a project is not allowed under this kind of parent.
        if (!NodeType.PROJECT.canBeChildOf(parent.getNodeType())) {
            throw new IllegalArgumentException(
                    "A PROJECT cannot be created under a " + parent.getNodeType()
            );
        }

        Client client = findClientById(parent.getClientId());

        if (!client.isActive()) {
            throw new IllegalArgumentException(
                    "Cannot add projects to an inactive client"
            );
        }

        assertCanManageClient(client, authentication);

        validateDates(request.startDate(), request.endDate());

        String name = request.name().trim();

        if (projectRepository.existsByNode_Parent_IdAndNameIgnoreCase(
                parent.getId(), name)) {
            throw new ResourceAlreadyExistsException(
                    "A project named '" + name + "' already exists here"
            );
        }

        EmployeeProfile manager = resolveProjectManager(request.managerId());
        User createdBy = getAuthenticatedUser(authentication);

        HierarchyNode node = hierarchyNodeService.createChildNode(
                NodeType.PROJECT, parent.getId()
        );

        Project project = new Project();
        project.setNode(node);
        project.setName(name);
        project.setDescription(trimOrNull(request.description()));
        project.setStartDate(request.startDate());
        project.setEndDate(request.endDate());
        project.setManager(manager);
        project.setCreatedBy(createdBy);

        return mapToResponse(projectRepository.save(project));
    }

    @Transactional(readOnly = true)
    public List<ProjectResponse> getProjects(
            Long clientId,
            Authentication authentication
    ) {

        List<Project> projects;

        if (getUserRoles(authentication).contains(RoleName.ROLE_ADMIN)) {
            projects = projectRepository.findAllForAdmin(clientId);
        } else {
            projects = projectRepository.findVisibleTo(
                    getCurrentProfile(authentication).getId(),
                    clientId
            );
        }

        return projects.stream().map(this::mapToResponse).toList();
    }

    @Transactional(readOnly = true)
    public ProjectResponse getProjectById(
            Long projectId,
            Authentication authentication
    ) {

        Project project = findProjectById(projectId);

        assertCanView(project, authentication);

        return mapToResponse(project);
    }

    @Transactional
    public ProjectResponse updateProject(
            Long projectId,
            ProjectUpdateRequest request,
            Authentication authentication
    ) {

        Project project = findProjectById(projectId);

        assertCanManageClient(
                findClientById(project.getNode().getClientId()),
                authentication
        );

        validateDates(request.startDate(), request.endDate());

        String name = request.name().trim();

        if (projectRepository.existsByNode_Parent_IdAndNameIgnoreCaseAndIdNot(
                project.getNode().getParent().getId(), name, projectId)) {
            throw new ResourceAlreadyExistsException(
                    "A project named '" + name + "' already exists here"
            );
        }

        project.setName(name);
        project.setDescription(trimOrNull(request.description()));
        project.setStartDate(request.startDate());
        project.setEndDate(request.endDate());

        return mapToResponse(projectRepository.save(project));
    }

    // Assign or reassign the Manager / Team Lead who runs the project.
    // Allowed for Admin, or the Manager assigned to the project's client.
    @Transactional
    public ProjectResponse reassignProjectManager(
            Long projectId,
            ProjectManagerAssignmentRequest request,
            Authentication authentication
    ) {

        Project project = findProjectById(projectId);

        assertCanManageClient(
                findClientById(project.getNode().getClientId()),
                authentication
        );

        EmployeeProfile newManager = resolveProjectManager(
                request.managerProfileId()
        );

        if (project.getManager().getId().equals(newManager.getId())) {
            throw new IllegalArgumentException(
                    "This employee is already assigned to the project."
            );
        }

        project.setManager(newManager);

        return mapToResponse(projectRepository.save(project));
    }

    @Transactional
    public ProjectResponse updateProjectStatus(
            Long projectId,
            ProjectStatusRequest request,
            Authentication authentication
    ) {

        Project project = findProjectById(projectId);

        assertCanManageClient(
                findClientById(project.getNode().getClientId()),
                authentication
        );

        project.setStatus(request.status());

        return mapToResponse(projectRepository.save(project));
    }

    // HELPER METHODS

    private Project findProjectById(Long projectId) {

        return projectRepository.findById(projectId)
                .orElseThrow(() ->
                        new ResourceNotFoundException(
                                "Project not found with ID: " + projectId
                        )
                );
    }

    private Client findClientById(Long clientId) {

        return clientRepository.findById(clientId)
                .orElseThrow(() ->
                        new ResourceNotFoundException(
                                "Client not found with ID: " + clientId
                        )
                );
    }

    // Admin, or the Manager assigned to the project's client.
    private void assertCanManageClient(
            Client client,
            Authentication authentication
    ) {

        Set<RoleName> roles = getUserRoles(authentication);

        if (roles.contains(RoleName.ROLE_ADMIN)) {
            return;
        }

        if (!roles.contains(RoleName.ROLE_MANAGER)) {
            throw new AccessDeniedException(
                    "You do not have permission to manage projects"
            );
        }

        if (!client.getManager().getId()
                .equals(getCurrentProfile(authentication).getId())) {
            throw new AccessDeniedException(
                    "You can only manage projects of clients assigned to you"
            );
        }
    }

    // Admin, the client's Manager, or the project's own manager.
    private void assertCanView(Project project, Authentication authentication) {

        if (getUserRoles(authentication).contains(RoleName.ROLE_ADMIN)) {
            return;
        }

        Long profileId = getCurrentProfile(authentication).getId();

        boolean isProjectManager = project.getManager().getId().equals(profileId);

        boolean isClientManager = findClientById(project.getNode().getClientId())
                .getManager().getId().equals(profileId);

        if (!isProjectManager && !isClientManager) {
            throw new AccessDeniedException(
                    "You do not have permission to view this project"
            );
        }
    }

    // Assumption: a project can be run by a Manager or a Team Lead.
    private EmployeeProfile resolveProjectManager(Long profileId) {

        EmployeeProfile profile = employeeProfileRepository.findById(profileId)
                .orElseThrow(() ->
                        new ResourceNotFoundException(
                                "Employee not found with ID: " + profileId
                        )
                );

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

    private EmployeeProfile getCurrentProfile(Authentication authentication) {

        return employeeProfileRepository
                .findByUser_Id(getPrincipal(authentication).getId())
                .orElseThrow(() ->
                        new AccessDeniedException("Employee profile not found")
                );
    }

    private User getAuthenticatedUser(Authentication authentication) {

        return userRepository.findById(getPrincipal(authentication).getId())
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
                .map(authority -> RoleName.valueOf(authority.getAuthority()))
                .collect(Collectors.toSet());
    }

    private String trimOrNull(String value) {

        if (value == null || value.isBlank()) {
            return null;
        }

        return value.trim();
    }

    private ProjectResponse mapToResponse(Project project) {

        HierarchyNode node = project.getNode();
        HierarchyNode parent = node.getParent();
        EmployeeProfile manager = project.getManager();
        User createdBy = project.getCreatedBy();

        Long clientId = node.getClientId();

        String clientName = clientRepository.findById(clientId)
                .map(Client::getClientName)
                .orElse("");

        return new ProjectResponse(
                project.getId(),
                parent.getId(),
                parent.getNodeType(),
                clientId,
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
