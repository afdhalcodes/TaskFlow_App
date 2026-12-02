package com.project.taskflowback.service;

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

import java.util.HashSet;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class HierarchyAccessService {

    private final ClientRepository clientRepository;
    private final CampaignRepository campaignRepository;
    private final ProjectRepository projectRepository;
    private final DeliverableRepository deliverableRepository;
    private final EmployeeProfileRepository employeeProfileRepository;
    private final UserRepository userRepository;

    public HierarchyAccessService(
            ClientRepository clientRepository,
            CampaignRepository campaignRepository,
            ProjectRepository projectRepository,
            DeliverableRepository deliverableRepository,
            EmployeeProfileRepository employeeProfileRepository,
            UserRepository userRepository
    ) {
        this.clientRepository = clientRepository;
        this.campaignRepository = campaignRepository;
        this.projectRepository = projectRepository;
        this.deliverableRepository = deliverableRepository;
        this.employeeProfileRepository = employeeProfileRepository;
        this.userRepository = userRepository;
    }

    public UserPrincipal getPrincipal(Authentication authentication) {
        if (authentication == null
                || !(authentication.getPrincipal() instanceof UserPrincipal principal)) {
            throw new AccessDeniedException(
                    "Authenticated user information is unavailable"
            );
        }
        return principal;
    }

    public Set<RoleName> getUserRoles(Authentication authentication) {
        return getPrincipal(authentication)
                .getAuthorities()
                .stream()
                .map(authority -> RoleName.valueOf(authority.getAuthority()))
                .collect(Collectors.toSet());
    }

    public boolean isAdmin(Authentication authentication) {
        return getUserRoles(authentication).contains(RoleName.ROLE_ADMIN);
    }

    public EmployeeProfile getCurrentProfile(Authentication authentication) {
        return employeeProfileRepository
                .findByUser_Id(getPrincipal(authentication).getId())
                .orElseThrow(() -> new AccessDeniedException(
                        "An employee profile is required to perform this action"
                ));
    }

    public User getAuthenticatedUser(Authentication authentication) {
        return userRepository.findById(getPrincipal(authentication).getId())
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Authenticated user not found"
                ));
    }

    public Client findClientById(Long clientId) {
        return clientRepository.findById(clientId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Client not found with ID: " + clientId
                ));
    }

    public void assertClientActive(Client client) {
        if (!client.isActive()) {
            throw new IllegalArgumentException(
                    "Cannot perform this operation under an inactive client"
            );
        }
    }

    /**
     * True if the caller is ADMIN, the root Client's Manager, or the Manager
     * of the given node or any of its ancestor Campaign/Project/Deliverable nodes.
     */
    @Transactional(readOnly = true)
    public boolean canManageBranch(HierarchyNode node, Authentication authentication) {
        Set<RoleName> roles = getUserRoles(authentication);
        if (roles.contains(RoleName.ROLE_ADMIN)) {
            return true;
        }
        if (!roles.contains(RoleName.ROLE_MANAGER)
                && !roles.contains(RoleName.ROLE_TEAM_LEAD)) {
            return false;
        }
        Long profileId = getCurrentProfile(authentication).getId();
        return canManageBranch(node, profileId);
    }

    @Transactional(readOnly = true)
    public boolean canManageBranch(HierarchyNode node, Long profileId) {
        Client client = findClientById(node.getClientId());
        if (client.getManager().getId().equals(profileId)) {
            return true;
        }

        HierarchyNode cursor = node;
        while (cursor != null) {
            if (isDirectNodeManager(cursor, profileId)) {
                return true;
            }
            cursor = cursor.getParent();
        }
        return false;
    }

    public void assertCanManageBranch(HierarchyNode node, Authentication authentication) {
        if (!canManageBranch(node, authentication)) {
            throw new AccessDeniedException(
                    "You do not have permission to manage items in this hierarchy branch"
            );
        }
    }

    /**
     * Walks up reportsTo chain so a Manager sees both direct reports (e.g. Team Leads)
     * and indirect reports (Employees reporting to those Team Leads).
     */
    @Transactional(readOnly = true)
    public boolean isSubordinate(EmployeeProfile employee, Long supervisorProfileId) {
        if (employee == null || supervisorProfileId == null) {
            return false;
        }
        Set<Long> visited = new HashSet<>();
        EmployeeProfile cursor = employee.getReportsTo();
        while (cursor != null && visited.add(cursor.getId())) {
            if (cursor.getId().equals(supervisorProfileId)) {
                return true;
            }
            cursor = cursor.getReportsTo();
        }
        return false;
    }

    public Set<Long> collectAncestorIdsIncludingSelf(HierarchyNode node) {
        Set<Long> ids = new HashSet<>();
        HierarchyNode cursor = node;
        while (cursor != null) {
            ids.add(cursor.getId());
            cursor = cursor.getParent();
        }
        return ids;
    }

    public EmployeeProfile resolveActiveEmployee(Long profileId) {
        EmployeeProfile profile = employeeProfileRepository.findById(profileId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Employee not found with ID: " + profileId
                ));
        if (!profile.getUser().isEnabled()) {
            throw new IllegalArgumentException(
                    "The selected employee has a disabled account"
            );
        }
        return profile;
    }

    public String trimOrNull(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return value.trim();
    }

    private boolean isDirectNodeManager(HierarchyNode node, Long profileId) {
        return switch (node.getNodeType()) {
            case CAMPAIGN -> campaignRepository.findById(node.getId())
                    .map(c -> c.getManager().getId().equals(profileId))
                    .orElse(false);
            case PROJECT -> projectRepository.findById(node.getId())
                    .map(p -> p.getManager().getId().equals(profileId))
                    .orElse(false);
            case DELIVERABLE -> deliverableRepository.findById(node.getId())
                    .map(d -> d.getManager().getId().equals(profileId))
                    .orElse(false);
            case CLIENT, TASK -> false;
        };
    }
}