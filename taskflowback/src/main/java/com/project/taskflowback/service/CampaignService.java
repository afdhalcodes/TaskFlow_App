package com.project.taskflowback.service;

import com.project.taskflowback.dto.campaign.*;
import com.project.taskflowback.exception.ResourceAlreadyExistsException;
import com.project.taskflowback.exception.ResourceNotFoundException;
import com.project.taskflowback.model.*;
import com.project.taskflowback.model.security.RoleName;
import com.project.taskflowback.model.security.User;
import com.project.taskflowback.repository.CampaignRepository;
import com.project.taskflowback.repository.ClientRepository;
import com.project.taskflowback.repository.EmployeeProfileRepository;
import com.project.taskflowback.repository.UserRepository;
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
public class CampaignService {

    private final CampaignRepository campaignRepository;
    private final ClientRepository clientRepository;
    private final EmployeeProfileRepository employeeProfileRepository;
    private final UserRepository userRepository;
    private final HierarchyNodeService hierarchyNodeService;

    public CampaignService(
            CampaignRepository campaignRepository,
            ClientRepository clientRepository,
            EmployeeProfileRepository employeeProfileRepository,
            UserRepository userRepository,
            HierarchyNodeService hierarchyNodeService
    ) {
        this.campaignRepository = campaignRepository;
        this.clientRepository = clientRepository;
        this.employeeProfileRepository = employeeProfileRepository;
        this.userRepository = userRepository;
        this.hierarchyNodeService = hierarchyNodeService;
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

        Client client = findClientById(parent.getId());

        if (!client.isActive()) {
            throw new IllegalArgumentException(
                    "Cannot add campaigns to an inactive client"
            );
        }

        assertCanManageClient(client, authentication);
        validateDates(request.startDate(), request.endDate());

        String name = request.name().trim();

        if (campaignRepository.existsByNode_Parent_IdAndNameIgnoreCase(parent.getId(), name)) {
            throw new ResourceAlreadyExistsException(
                    "A campaign named '" + name + "' already exists for this client"
            );
        }

        EmployeeProfile manager = resolveCampaignManager(request.managerId());
        User createdBy = getAuthenticatedUser(authentication);

        HierarchyNode node = hierarchyNodeService.createChildNode(
                NodeType.CAMPAIGN,
                parent.getId()
        );

        Campaign campaign = new Campaign();
        campaign.setNode(node);
        campaign.setName(name);
        campaign.setDescription(trimOrNull(request.description()));
        campaign.setStartDate(request.startDate());
        campaign.setEndDate(request.endDate());
        campaign.setManager(manager);
        campaign.setCreatedBy(createdBy);

        return mapToResponse(campaignRepository.save(campaign), client.getClientName());
    }

    @Transactional(readOnly = true)
    public List<CampaignResponse> getCampaigns(
            Long clientId,
            Authentication authentication
    ) {
        List<Campaign> campaigns;

        if (getUserRoles(authentication).contains(RoleName.ROLE_ADMIN)) {
            campaigns = campaignRepository.findAllForAdmin(clientId);
        } else {
            campaigns = campaignRepository.findVisibleTo(
                    getCurrentProfile(authentication).getId(),
                    clientId
            );
        }

        if (campaigns.isEmpty()) {
            return List.of();
        }

        Set<Long> clientIds = campaigns.stream()
                .map(c -> c.getNode().getClientId())
                .collect(Collectors.toSet());

        Map<Long, String> clientNamesById = clientRepository.findAllById(clientIds).stream()
                .collect(Collectors.toMap(Client::getId, Client::getClientName));

        return campaigns.stream()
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
        Client client = findClientById(campaign.getNode().getClientId());

        assertCanView(campaign, client, authentication);

        return mapToResponse(campaign, client.getClientName());
    }

    @Transactional
    public CampaignResponse updateCampaign(
            Long campaignId,
            CampaignUpdateRequest request,
            Authentication authentication
    ) {
        Campaign campaign = findCampaignById(campaignId);
        Client client = findClientById(campaign.getNode().getClientId());

        assertCanManageClient(client, authentication);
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
        campaign.setDescription(trimOrNull(request.description()));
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
        Client client = findClientById(campaign.getNode().getClientId());

        assertCanManageClient(client, authentication);

        campaign.setStatus(request.status());

        return mapToResponse(campaignRepository.save(campaign), client.getClientName());
    }

    @Transactional
    public CampaignResponse reassignCampaignManager(
            Long campaignId,
            CampaignManagerAssignmentRequest request,
            Authentication authentication
    ) {
        Campaign campaign = findCampaignById(campaignId);
        Client client = findClientById(campaign.getNode().getClientId());

        assertCanManageClient(client, authentication);

        EmployeeProfile newManager = resolveCampaignManager(request.managerProfileId());

        if (campaign.getManager().getId().equals(newManager.getId())) {
            throw new IllegalArgumentException(
                    "This employee is already assigned to the campaign."
            );
        }

        campaign.setManager(newManager);

        return mapToResponse(campaignRepository.save(campaign), client.getClientName());
    }

    // HELPER METHODS

    private Campaign findCampaignById(Long campaignId) {
        return campaignRepository.findById(campaignId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Campaign not found with ID: " + campaignId
                ));
    }

    private Client findClientById(Long clientId) {
        return clientRepository.findById(clientId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Client not found with ID: " + clientId
                ));
    }

    private void assertCanManageClient(Client client, Authentication authentication) {
        Set<RoleName> roles = getUserRoles(authentication);

        if (roles.contains(RoleName.ROLE_ADMIN)) {
            return;
        }

        if (!roles.contains(RoleName.ROLE_MANAGER)) {
            throw new AccessDeniedException(
                    "You do not have permission to manage campaigns"
            );
        }

        if (!client.getManager().getId().equals(getCurrentProfile(authentication).getId())) {
            throw new AccessDeniedException(
                    "You can only manage campaigns of clients assigned to you"
            );
        }
    }

    private void assertCanView(
            Campaign campaign,
            Client client,
            Authentication authentication
    ) {
        if (getUserRoles(authentication).contains(RoleName.ROLE_ADMIN)) {
            return;
        }

        Long profileId = getCurrentProfile(authentication).getId();

        boolean isCampaignManager = campaign.getManager().getId().equals(profileId);
        boolean isClientManager = client.getManager().getId().equals(profileId);

        if (!isCampaignManager && !isClientManager) {
            throw new AccessDeniedException(
                    "You do not have permission to view this campaign"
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