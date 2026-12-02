package com.project.taskflowback.service;

import com.project.taskflowback.dto.campaign.*;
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
public class CampaignService {

    private final CampaignRepository campaignRepository;
    private final ClientRepository clientRepository;
    private final ProjectRepository projectRepository;
    private final DeliverableRepository deliverableRepository;
    private final TaskRepository taskRepository;
    private final EmployeeProfileRepository employeeProfileRepository;
    private final HierarchyNodeService hierarchyNodeService;
    private final HierarchyAccessService accessService;
    private final NotificationService notificationService;

    public CampaignService(
            CampaignRepository campaignRepository,
            ClientRepository clientRepository,
            ProjectRepository projectRepository,
            DeliverableRepository deliverableRepository,
            TaskRepository taskRepository,
            EmployeeProfileRepository employeeProfileRepository,
            HierarchyNodeService hierarchyNodeService,
            HierarchyAccessService accessService,
            NotificationService notificationService
    ) {
        this.campaignRepository = campaignRepository;
        this.clientRepository = clientRepository;
        this.projectRepository = projectRepository;
        this.deliverableRepository = deliverableRepository;
        this.taskRepository = taskRepository;
        this.employeeProfileRepository = employeeProfileRepository;
        this.hierarchyNodeService = hierarchyNodeService;
        this.accessService = accessService;
        this.notificationService = notificationService;
    }

    @Transactional
    public CampaignResponse createCampaign(
            CampaignCreateRequest request,
            Authentication authentication
    ) {
        HierarchyNode parent = hierarchyNodeService.getNode(request.clientId());

        if (!NodeType.CAMPAIGN.canBeChildOf(parent.getNodeType())) {
            throw new IllegalArgumentException(
                    "A CAMPAIGN cannot be created under a " + parent.getNodeType()
            );
        }

        Client client = accessService.findClientById(parent.getId());
        accessService.assertClientActive(client);
        assertCanManageClient(client, authentication);
        validateDates(request.startDate(), request.endDate());

        String name = request.name().trim();

        if (campaignRepository.existsByNode_Parent_IdAndNameIgnoreCase(parent.getId(), name)) {
            throw new ResourceAlreadyExistsException(
                    "A campaign named '" + name + "' already exists for this client"
            );
        }

        EmployeeProfile manager = resolveCampaignManager(request.managerId());
        User createdBy = accessService.getAuthenticatedUser(authentication);

        HierarchyNode node = hierarchyNodeService.createChildNode(
                NodeType.CAMPAIGN,
                parent.getId()
        );

        Campaign campaign = new Campaign();
        campaign.setNode(node);
        campaign.setName(name);
        campaign.setDescription(accessService.trimOrNull(request.description()));
        campaign.setStartDate(request.startDate());
        campaign.setEndDate(request.endDate());
        campaign.setManager(manager);
        campaign.setCreatedBy(createdBy);

        Campaign saved = campaignRepository.save(campaign);

        notificationService.notifyAssignment(
                manager.getUser(),
                createdBy,
                NotificationType.CAMPAIGN_ASSIGNED,
                "Campaign",
                saved.getName(),
                "CAMPAIGN",
                saved.getId(),
                null
        );

        return mapToResponse(saved, client.getClientName());
    }

    @Transactional(readOnly = true)
    public List<CampaignResponse> getCampaigns(
            Long clientId,
            Authentication authentication
    ) {
        List<Campaign> all = campaignRepository.findAllForAdmin(clientId);
        if (all.isEmpty()) {
            return List.of();
        }

        List<Campaign> visible;
        if (accessService.isAdmin(authentication)) {
            visible = all;
        } else {
            Set<Long> visibleIds = collectVisibleCampaignIds(all, clientId, authentication);
            visible = all.stream()
                    .filter(c -> visibleIds.contains(c.getId()))
                    .toList();
        }

        if (visible.isEmpty()) {
            return List.of();
        }

        Set<Long> clientIds = visible.stream()
                .map(c -> c.getNode().getClientId())
                .collect(Collectors.toSet());

        Map<Long, String> clientNamesById = clientRepository.findAllById(clientIds).stream()
                .collect(Collectors.toMap(Client::getId, Client::getClientName));

        return visible.stream()
                .map(c -> mapToResponse(
                        c,
                        clientNamesById.getOrDefault(c.getNode().getClientId(), "")
                ))
                .toList();
    }

    @Transactional(readOnly = true)
    public CampaignResponse getCampaignById(
            Long campaignId,
            Authentication authentication
    ) {
        Campaign campaign = findCampaignById(campaignId);
        Client client = accessService.findClientById(campaign.getNode().getClientId());

        if (!accessService.isAdmin(authentication)) {
            Set<Long> visibleIds = collectVisibleCampaignIds(List.of(campaign), null, authentication);
            if (!visibleIds.contains(campaign.getId())) {
                throw new AccessDeniedException(
                        "You do not have permission to view this campaign"
                );
            }
        }

        return mapToResponse(campaign, client.getClientName());
    }

    @Transactional
    public CampaignResponse updateCampaign(
            Long campaignId,
            CampaignUpdateRequest request,
            Authentication authentication
    ) {
        Campaign campaign = findCampaignById(campaignId);
        Client client = accessService.findClientById(campaign.getNode().getClientId());

        assertCanEditCampaign(campaign, client, authentication);
        validateDates(request.startDate(), request.endDate());

        String name = request.name().trim();

        if (campaignRepository.existsByNode_Parent_IdAndNameIgnoreCaseAndIdNot(
                campaign.getNode().getParent().getId(),
                name,
                campaignId
        )) {
            throw new ResourceAlreadyExistsException(
                    "A campaign named '" + name + "' already exists for this client"
            );
        }

        campaign.setName(name);
        campaign.setDescription(accessService.trimOrNull(request.description()));
        campaign.setStartDate(request.startDate());
        campaign.setEndDate(request.endDate());

        return mapToResponse(campaignRepository.save(campaign), client.getClientName());
    }

    @Transactional
    public CampaignResponse updateCampaignStatus(
            Long campaignId,
            CampaignStatusRequest request,
            Authentication authentication
    ) {
        Campaign campaign = findCampaignById(campaignId);
        Client client = accessService.findClientById(campaign.getNode().getClientId());

        if (!isCreator(campaign, authentication)) {
            accessService.assertCanManageBranch(campaign.getNode(), authentication);
        }

        CampaignStatus prev = campaign.getStatus();
        campaign.setStatus(request.status());
        Campaign saved = campaignRepository.save(campaign);

        if (prev != request.status()
                && (request.status() == CampaignStatus.ON_HOLD
                || request.status() == CampaignStatus.COMPLETED
                || request.status() == CampaignStatus.CANCELLED)) {
            User actor = accessService.getAuthenticatedUser(authentication);
            notificationService.notifyNodeStatusChange(
                    saved.getManager().getUser(),
                    actor,
                    "Campaign",
                    saved.getName(),
                    request.status().name(),
                    "CAMPAIGN",
                    saved.getId()
            );
        }

        return mapToResponse(saved, client.getClientName());
    }

    @Transactional
    public CampaignResponse reassignCampaignManager(
            Long campaignId,
            CampaignManagerAssignmentRequest request,
            Authentication authentication
    ) {
        Campaign campaign = findCampaignById(campaignId);
        Client client = accessService.findClientById(campaign.getNode().getClientId());

        assertCanEditCampaign(campaign, client, authentication);

        EmployeeProfile newManager = resolveCampaignManager(request.managerProfileId());

        if (campaign.getManager().getId().equals(newManager.getId())) {
            throw new IllegalArgumentException(
                    "This employee is already assigned to the campaign."
            );
        }

        campaign.setManager(newManager);
        Campaign saved = campaignRepository.save(campaign);

        User actor = accessService.getAuthenticatedUser(authentication);
        notificationService.notifyAssignment(
                newManager.getUser(),
                actor,
                NotificationType.CAMPAIGN_ASSIGNED,
                "Campaign",
                saved.getName(),
                "CAMPAIGN",
                saved.getId(),
                null
        );

        return mapToResponse(saved, client.getClientName());
    }

    private Set<Long> collectVisibleCampaignIds(
            List<Campaign> allCampaigns,
            Long clientId,
            Authentication authentication
    ) {
        Long profileId = accessService.getCurrentProfile(authentication).getId();
        Long currentUserId = accessService.getPrincipal(authentication).getId();
        Set<RoleName> roles = accessService.getUserRoles(authentication);
        boolean isManagerOrLead = roles.contains(RoleName.ROLE_MANAGER)
                || roles.contains(RoleName.ROLE_TEAM_LEAD);

        Set<Long> visibleIds = new HashSet<>();

        for (Campaign c : allCampaigns) {
            if (c.getCreatedBy().getId().equals(currentUserId)) {
                visibleIds.add(c.getId());
            }
        }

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
                visibleIds.addAll(accessService.collectAncestorIdsIncludingSelf(task.getNode()));
            }
        }

        if (!isManagerOrLead) {
            return visibleIds;
        }

        for (Campaign c : campaignRepository.findVisibleTo(profileId, clientId)) {
            visibleIds.add(c.getId());
        }

        for (Project p : projectRepository.findAllForAdmin(clientId)) {
            if (p.getManager().getId().equals(profileId)
                    || p.getCreatedBy().getId().equals(currentUserId)) {
                visibleIds.addAll(accessService.collectAncestorIdsIncludingSelf(p.getNode()));
            }
        }

        for (Deliverable d : deliverableRepository.findAllForAdmin(null, clientId)) {
            if (d.getManager().getId().equals(profileId)
                    || d.getCreatedBy().getId().equals(currentUserId)) {
                visibleIds.addAll(accessService.collectAncestorIdsIncludingSelf(d.getNode()));
            }
        }

        return visibleIds;
    }

    private Campaign findCampaignById(Long campaignId) {
        return campaignRepository.findById(campaignId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Campaign not found with ID: " + campaignId
                ));
    }

    private boolean isCreator(Campaign campaign, Authentication authentication) {
        Long currentUserId = accessService.getPrincipal(authentication).getId();
        return campaign.getCreatedBy().getId().equals(currentUserId);
    }

    private void assertCanEditCampaign(
            Campaign campaign,
            Client client,
            Authentication authentication
    ) {
        if (accessService.isAdmin(authentication) || isCreator(campaign, authentication)) {
            return;
        }
        assertCanManageClient(client, authentication);
    }

    private void assertCanManageClient(Client client, Authentication authentication) {
        Set<RoleName> roles = accessService.getUserRoles(authentication);

        if (roles.contains(RoleName.ROLE_ADMIN)) {
            return;
        }

        if (!roles.contains(RoleName.ROLE_MANAGER)) {
            throw new AccessDeniedException(
                    "You do not have permission to manage campaigns"
            );
        }

        if (!client.getManager().getId().equals(accessService.getCurrentProfile(authentication).getId())) {
            throw new AccessDeniedException(
                    "You can only manage campaigns of clients assigned to you"
            );
        }
    }

    private EmployeeProfile resolveCampaignManager(Long profileId) {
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
                    "The campaign manager must be a Manager or Team Lead"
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

    private CampaignResponse mapToResponse(Campaign campaign, String clientName) {
        EmployeeProfile manager = campaign.getManager();
        User createdBy = campaign.getCreatedBy();

        return new CampaignResponse(
                campaign.getId(),
                campaign.getNode().getClientId(),
                clientName,
                campaign.getName(),
                campaign.getDescription(),
                campaign.getStatus(),
                campaign.getStartDate(),
                campaign.getEndDate(),
                manager.getId(),
                manager.getFullName(),
                createdBy.getId(),
                createdBy.getUsername(),
                campaign.getCreatedAt(),
                campaign.getUpdatedAt()
        );
    }
}