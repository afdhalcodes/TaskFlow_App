package com.project.taskflowback.service;

import com.project.taskflowback.dto.calendar.CalendarDeadlineResponse;
import com.project.taskflowback.dto.campaign.CampaignResponse;
import com.project.taskflowback.dto.deliverable.DeliverableResponse;
import com.project.taskflowback.dto.project.ProjectResponse;
import com.project.taskflowback.dto.task.TaskResponse;
import com.project.taskflowback.model.*;
import com.project.taskflowback.model.security.RoleName;
import com.project.taskflowback.repository.ClientRepository;
import com.project.taskflowback.repository.ProjectRepository;
import org.springframework.data.domain.Sort;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.*;

@Service
public class CalendarService {

    private final ClientRepository clientRepository;
    private final ProjectRepository projectRepository;
    private final CampaignService campaignService;
    private final ProjectService projectService;
    private final DeliverableService deliverableService;
    private final TaskService taskService;
    private final HierarchyAccessService accessService;

    public CalendarService(
            ClientRepository clientRepository,
            ProjectRepository projectRepository,
            CampaignService campaignService,
            ProjectService projectService,
            DeliverableService deliverableService,
            TaskService taskService,
            HierarchyAccessService accessService
    ) {
        this.clientRepository = clientRepository;
        this.projectRepository = projectRepository;
        this.campaignService = campaignService;
        this.projectService = projectService;
        this.deliverableService = deliverableService;
        this.taskService = taskService;
        this.accessService = accessService;
    }

    @Transactional(readOnly = true)
    public List<CalendarDeadlineResponse> getDeadlines(
            NodeType type,
            Long clientId,
            Long ownerProfileId,
            String status,
            boolean overdueOnly,
            LocalDate startDate,
            LocalDate endDate,
            Authentication authentication
    ) {
        Set<RoleName> roles = accessService.getUserRoles(authentication);
        boolean isAdmin = roles.contains(RoleName.ROLE_ADMIN);
        boolean isManager = roles.contains(RoleName.ROLE_MANAGER);
        boolean isTeamLead = roles.contains(RoleName.ROLE_TEAM_LEAD);
        Long profileId = isAdmin ? null : accessService.getCurrentProfile(authentication).getId();

        LocalDate today = LocalDate.now();
        List<CalendarDeadlineResponse> items = new ArrayList<>();

        // 1. CLIENT deadlines -> Admin (all), Manager (clients they maintain)
        if ((isAdmin || isManager) && (type == null || type == NodeType.CLIENT)) {
            List<Client> clients = clientRepository.findAll(Sort.by(Sort.Direction.ASC, "clientName"));
            for (Client c : clients) {
                if (c.getDeadlineDate() == null) {
                    continue;
                }
                if (!isAdmin && !c.getManager().getId().equals(profileId)) {
                    continue;
                }
                boolean isOverdue = c.isActive() && c.getDeadlineDate().isBefore(today);
                items.add(new CalendarDeadlineResponse(
                        "CLIENT-" + c.getId(),
                        c.getId(),
                        NodeType.CLIENT,
                        c.getId(),
                        c.getClientName(),
                        c.getClientName(),
                        c.isActive() ? "ACTIVE" : "INACTIVE",
                        null,
                        null,
                        c.getDeadlineDate(),
                        null,
                        c.getManager().getId(),
                        c.getManager().getFullName(),
                        isOverdue,
                        false
                ));
            }
        }

        // 2. CAMPAIGN deadlines -> Admin (all), Manager (campaigns they manage or under maintained clients)
        if ((isAdmin || isManager) && (type == null || type == NodeType.CAMPAIGN)) {
            List<CampaignResponse> campaigns = campaignService.getCampaigns(clientId, authentication);
            for (CampaignResponse camp : campaigns) {
                if (camp.endDate() == null) {
                    continue;
                }
                if (!isAdmin && !isManagedCampaign(camp, profileId)) {
                    continue;
                }
                boolean isOverdue = camp.endDate().isBefore(today)
                        && camp.status() != CampaignStatus.COMPLETED
                        && camp.status() != CampaignStatus.CANCELLED;
                items.add(new CalendarDeadlineResponse(
                        "CAMPAIGN-" + camp.id(),
                        camp.id(),
                        NodeType.CAMPAIGN,
                        camp.clientId(),
                        camp.clientName(),
                        camp.name(),
                        camp.status().name(),
                        null,
                        camp.startDate(),
                        camp.endDate(),
                        null,
                        camp.managerProfileId(),
                        camp.managerName(),
                        isOverdue,
                        false
                ));
            }
        }

        // 3. PROJECT deadlines -> Admin (all), Manager (maintained), Team Lead (assigned to project)
        if ((isAdmin || isManager || isTeamLead) && (type == null || type == NodeType.PROJECT)) {
            List<ProjectResponse> projects = projectService.getProjects(clientId, authentication);
            for (ProjectResponse proj : projects) {
                if (proj.endDate() == null) {
                    continue;
                }
                if (isTeamLead && !isAdmin && !isManager
                        && !Objects.equals(proj.managerProfileId(), profileId)) {
                    continue;
                }
                if (isManager && !isAdmin && !isMaintainedProject(proj.id(), profileId)) {
                    continue;
                }
                boolean isOverdue = proj.endDate().isBefore(today)
                        && proj.status() != ProjectStatus.COMPLETED
                        && proj.status() != ProjectStatus.CANCELLED;
                items.add(new CalendarDeadlineResponse(
                        "PROJECT-" + proj.id(),
                        proj.id(),
                        NodeType.PROJECT,
                        proj.clientId(),
                        proj.clientName(),
                        proj.name(),
                        proj.status().name(),
                        null,
                        proj.startDate(),
                        proj.endDate(),
                        null,
                        proj.managerProfileId(),
                        proj.managerName(),
                        isOverdue,
                        false
                ));
            }
        }

        // 4. DELIVERABLE deadlines -> Admin (all), Manager (maintained), Team Lead (visible/assigned)
        if ((isAdmin || isManager || isTeamLead) && (type == null || type == NodeType.DELIVERABLE)) {
            List<DeliverableResponse> deliverables =
                    deliverableService.getDeliverables(null, clientId, authentication);
            for (DeliverableResponse deliv : deliverables) {
                if (deliv.dueDate() == null) {
                    continue;
                }
                boolean isOverdue = deliv.dueDate().isBefore(today)
                        && deliv.status() != DeliverableStatus.COMPLETED
                        && deliv.status() != DeliverableStatus.CANCELLED;
                items.add(new CalendarDeadlineResponse(
                        "DELIVERABLE-" + deliv.id(),
                        deliv.id(),
                        NodeType.DELIVERABLE,
                        deliv.clientId(),
                        deliv.clientName(),
                        deliv.name(),
                        deliv.status().name(),
                        null,
                        deliv.startDate(),
                        deliv.dueDate(),
                        null,
                        deliv.managerProfileId(),
                        deliv.managerName(),
                        isOverdue,
                        false
                ));
            }
        }

        // 5. TASK deadlines -> Admin (all), Manager/Team Lead (maintained/visible), Employee (my tasks)
        if (type == null || type == NodeType.TASK) {
            List<TaskResponse> tasks = (isAdmin || isManager || isTeamLead)
                    ? taskService.getTasks(null, clientId, null, null, false, authentication)
                    : taskService.getMyTasks(null, null, false, authentication);

            for (TaskResponse task : tasks) {
                if (task.dueAt() == null) {
                    continue;
                }
                items.add(new CalendarDeadlineResponse(
                        "TASK-" + task.id(),
                        task.id(),
                        NodeType.TASK,
                        task.clientId(),
                        task.clientName(),
                        task.title(),
                        task.status().name(),
                        task.priority(),
                        task.startAt() != null ? task.startAt().toLocalDate() : null,
                        task.dueAt().toLocalDate(),
                        task.dueAt(),
                        task.assignedToProfileId(),
                        task.assignedToName(),
                        task.overdue(),
                        task.locked()
                ));
            }
        }

        String normalizedStatus = status != null && !status.isBlank() && !"ALL".equalsIgnoreCase(status)
                ? status.trim().toUpperCase(Locale.ROOT)
                : null;

        return items.stream()
                .filter(item -> clientId == null || Objects.equals(item.clientId(), clientId))
                .filter(item -> ownerProfileId == null || Objects.equals(item.ownerProfileId(), ownerProfileId))
                .filter(item -> normalizedStatus == null || normalizedStatus.equals(item.status()))
                .filter(item -> !overdueOnly || item.overdue())
                .filter(item -> startDate == null || !item.deadlineDate().isBefore(startDate))
                .filter(item -> endDate == null || !item.deadlineDate().isAfter(endDate))
                .sorted(Comparator
                        .comparing(CalendarDeadlineResponse::deadlineDate)
                        .thenComparing(
                                CalendarDeadlineResponse::deadlineAt,
                                Comparator.nullsLast(Comparator.naturalOrder())
                        )
                        .thenComparing(CalendarDeadlineResponse::title, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    private boolean isManagedCampaign(CampaignResponse camp, Long profileId) {
        if (Objects.equals(camp.managerProfileId(), profileId)) {
            return true;
        }
        Client client = accessService.findClientById(camp.clientId());
        return client.getManager().getId().equals(profileId);
    }

    private boolean isMaintainedProject(Long projectId, Long profileId) {
        return projectRepository.findById(projectId)
                .map(p -> p.getManager().getId().equals(profileId)
                        || accessService.canManageBranch(p.getNode().getParent(), profileId))
                .orElse(false);
    }
}