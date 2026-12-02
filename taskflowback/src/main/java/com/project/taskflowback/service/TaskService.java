package com.project.taskflowback.service;

import com.project.taskflowback.dto.task.*;
import com.project.taskflowback.exception.ResourceNotFoundException;
import com.project.taskflowback.model.*;
import com.project.taskflowback.model.security.RoleName;
import com.project.taskflowback.model.security.User;
import com.project.taskflowback.repository.ClientRepository;
import com.project.taskflowback.repository.EmployeeProfileRepository;
import com.project.taskflowback.repository.HierarchyResourceRepository;
import com.project.taskflowback.repository.TaskRepository;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class TaskService {

    private final TaskRepository taskRepository;
    private final ClientRepository clientRepository;
    private final EmployeeProfileRepository employeeProfileRepository;
    private final HierarchyResourceRepository resourceRepository;
    private final HierarchyNodeService hierarchyNodeService;
    private final HierarchyAccessService accessService;
    private final NotificationService notificationService;

    public TaskService(
            TaskRepository taskRepository,
            ClientRepository clientRepository,
            EmployeeProfileRepository employeeProfileRepository,
            HierarchyResourceRepository resourceRepository,
            HierarchyNodeService hierarchyNodeService,
            HierarchyAccessService accessService,
            NotificationService notificationService
    ) {
        this.taskRepository = taskRepository;
        this.clientRepository = clientRepository;
        this.employeeProfileRepository = employeeProfileRepository;
        this.resourceRepository = resourceRepository;
        this.hierarchyNodeService = hierarchyNodeService;
        this.accessService = accessService;
        this.notificationService = notificationService;
    }

    @Transactional
    public TaskResponse createTask(
            TaskCreateRequest request,
            Authentication authentication
    ) {
        HierarchyNode parent = hierarchyNodeService.getNode(request.parentNodeId());

        if (!NodeType.TASK.canBeChildOf(parent.getNodeType())) {
            throw new IllegalArgumentException(
                    "A TASK cannot be created under a " + parent.getNodeType()
            );
        }

        Client client = accessService.findClientById(parent.getClientId());
        accessService.assertClientActive(client);
        accessService.assertCanManageBranch(parent, authentication);
        validateTaskTimes(request.startAt(), request.dueAt());

        EmployeeProfile assignee = accessService.resolveActiveEmployee(request.assignedToId());
        User createdBy = accessService.getAuthenticatedUser(authentication);

        HierarchyNode node = hierarchyNodeService.createChildNode(
                NodeType.TASK,
                parent.getId()
        );

        LocalDateTime now = LocalDateTime.now();
        TaskPriority priority = request.priority() != null ? request.priority() : TaskPriority.MEDIUM;

        Task task = new Task();
        task.setNode(node);
        task.setTitle(request.title().trim());
        task.setDescription(accessService.trimOrNull(request.description()));
        task.setAssignedTo(assignee);
        task.setCreatedBy(createdBy);
        task.setStartAt(request.startAt());
        task.setDueAt(request.dueAt());
        task.setPriority(priority);
        task.setUnlockNotified(request.startAt() == null || !now.isBefore(request.startAt()));

        Task saved = taskRepository.save(task);

        notificationService.notifyAssignment(
                assignee.getUser(),
                createdBy,
                NotificationType.TASK_ASSIGNED,
                "Task",
                saved.getTitle(),
                "TASK",
                saved.getId(),
                null
        );

        if (priority == TaskPriority.HIGH) {
            notificationService.notifyTaskPriorityHigh(saved, TaskPriority.MEDIUM);
        } else if (priority == TaskPriority.URGENT) {
            notificationService.notifyTaskPriorityUrgent(saved, TaskPriority.MEDIUM);
        }

        return mapSingle(saved, client.getClientName(), false, now);
    }

    @Transactional(readOnly = true)
    public List<TaskResponse> getTasks(
            Long parentNodeId,
            Long clientId,
            TaskStatus status,
            TaskPriority priority,
            boolean overdueOnly,
            Authentication authentication
    ) {
        List<Task> all = taskRepository.findAllFiltered(parentNodeId, clientId, status, priority);
        LocalDateTime now = LocalDateTime.now();

        boolean admin = accessService.isAdmin(authentication);
        Long currentUserId = accessService.getPrincipal(authentication).getId();

        if (admin) {
            List<Task> filtered = overdueOnly
                    ? all.stream().filter(t -> isOverdue(t, now)).toList()
                    : all;
            return mapList(filtered, null, currentUserId, true, now);
        }

        Long profileId = accessService.getCurrentProfile(authentication).getId();
        Set<RoleName> roles = accessService.getUserRoles(authentication);
        boolean isManagerOrLead = roles.contains(RoleName.ROLE_MANAGER)
                || roles.contains(RoleName.ROLE_TEAM_LEAD);

        Map<Long, Boolean> branchCache = new HashMap<>();
        Map<Long, Boolean> subordinateCache = new HashMap<>();

        List<Task> visible = all.stream()
                .filter(t -> canViewTask(
                        t,
                        currentUserId,
                        profileId,
                        isManagerOrLead,
                        branchCache,
                        subordinateCache
                ))
                .filter(t -> !overdueOnly || isOverdue(t, now))
                .toList();

        return mapList(visible, profileId, currentUserId, false, now);
    }

    @Transactional(readOnly = true)
    public List<TaskResponse> getMyTasks(
            TaskStatus status,
            TaskPriority priority,
            boolean overdueOnly,
            Authentication authentication
    ) {
        Long currentUserId = accessService.getPrincipal(authentication).getId();
        Long profileId = accessService.getCurrentProfile(authentication).getId();
        boolean admin = accessService.isAdmin(authentication);
        LocalDateTime now = LocalDateTime.now();

        List<Task> mine = taskRepository.findAssignedToEmployee(profileId, status, priority);
        List<Task> filtered = overdueOnly
                ? mine.stream().filter(t -> isOverdue(t, now)).toList()
                : mine;

        return mapList(filtered, profileId, currentUserId, admin, now);
    }

    @Transactional(readOnly = true)
    public TaskResponse getTaskById(Long taskId, Authentication authentication) {
        Task task = findTaskById(taskId);
        LocalDateTime now = LocalDateTime.now();
        boolean admin = accessService.isAdmin(authentication);

        if (!admin) {
            Long currentUserId = accessService.getPrincipal(authentication).getId();
            Long profileId = accessService.getCurrentProfile(authentication).getId();
            Set<RoleName> roles = accessService.getUserRoles(authentication);
            boolean isManagerOrLead = roles.contains(RoleName.ROLE_MANAGER)
                    || roles.contains(RoleName.ROLE_TEAM_LEAD);

            boolean canSee = canViewTask(
                    task,
                    currentUserId,
                    profileId,
                    isManagerOrLead,
                    new HashMap<>(),
                    new HashMap<>()
            );

            if (!canSee) {
                throw new AccessDeniedException("You do not have permission to view this task");
            }

            if (shouldMaskForAssignee(task, currentUserId, profileId, now)) {
                throw new AccessDeniedException(
                        "This task is locked until " + task.getStartAt()
                );
            }
        }

        Client client = accessService.findClientById(task.getNode().getClientId());
        return mapSingle(task, client.getClientName(), false, now);
    }

    @Transactional
    public TaskResponse updateTask(
            Long taskId,
            TaskUpdateRequest request,
            Authentication authentication
    ) {
        Task task = findTaskById(taskId);
        assertCanManageTask(task, authentication);
        validateTaskTimes(request.startAt(), request.dueAt());

        LocalDateTime now = LocalDateTime.now();
        task.setTitle(request.title().trim());
        task.setDescription(accessService.trimOrNull(request.description()));
        task.setStartAt(request.startAt());
        task.setDueAt(request.dueAt());
        task.setUnlockNotified(request.startAt() == null || !now.isBefore(request.startAt()));

        if (request.dueAt() == null || request.dueAt().isAfter(now)) {
            task.setOverdueEscalated(false);
            if (task.getStatus() == TaskStatus.OVERDUE) {
                task.setStatus(TaskStatus.IN_PROGRESS);
            }
        }

        Task saved = taskRepository.save(task);

        // Keep task-level resource unlock/expiry schedule aligned with the task
        List<HierarchyResource> taskResources = resourceRepository.findAllByNodeId(saved.getId());
        if (!taskResources.isEmpty()) {
            for (HierarchyResource resource : taskResources) {
                resource.setReleaseAt(saved.getStartAt());
                resource.setExpiryAt(saved.getDueAt());
            }
            resourceRepository.saveAll(taskResources);
        }

        Client client = accessService.findClientById(saved.getNode().getClientId());
        return mapSingle(saved, client.getClientName(), false, now);
    }

    @Transactional
    public TaskResponse startTask(Long taskId, Authentication authentication) {
        Task task = findTaskById(taskId);
        LocalDateTime now = LocalDateTime.now();

        if (!accessService.isAdmin(authentication)) {
            Long currentUserId = accessService.getPrincipal(authentication).getId();
            Long profileId = accessService.getCurrentProfile(authentication).getId();
            boolean isAssignee = task.getAssignedTo().getId().equals(profileId);
            boolean isManager = canManageTaskCheck(task, currentUserId, profileId);

            if (!isAssignee && !isManager) {
                throw new AccessDeniedException(
                        "Only the assigned employee or supervisor can start this task"
                );
            }

            if (!isManager && isLocked(task, now)) {
                throw new AccessDeniedException(
                        "This task is locked until " + task.getStartAt()
                );
            }
        }

        if (task.getStatus() != TaskStatus.NOT_STARTED
                && task.getStatus() != TaskStatus.REVISION_REQUIRED
                && task.getStatus() != TaskStatus.OVERDUE) {
            throw new IllegalArgumentException(
                    "Task can only be started when status is NOT_STARTED, REVISION_REQUIRED, or OVERDUE"
            );
        }

        task.setStatus(TaskStatus.IN_PROGRESS);
        Client client = accessService.findClientById(task.getNode().getClientId());
        return mapSingle(taskRepository.save(task), client.getClientName(), false, now);
    }

    @Transactional
    public TaskResponse updateTaskStatus(
            Long taskId,
            TaskStatusRequest request,
            Authentication authentication
    ) {
        Task task = findTaskById(taskId);
        assertCanManageTask(task, authentication);

        TaskStatus prev = task.getStatus();
        TaskStatus next = request.status();
        LocalDateTime now = LocalDateTime.now();

        if (next == TaskStatus.COMPLETED) {
            if (task.getCompletedAt() == null) {
                task.setCompletedAt(now);
            }
        } else {
            task.setCompletedAt(null);
        }

        if (next != TaskStatus.OVERDUE) {
            task.setOverdueEscalated(false);
        }

        task.setStatus(next);
        Task saved = taskRepository.save(task);

        if (next == TaskStatus.COMPLETED && prev != TaskStatus.COMPLETED) {
            User actor = accessService.getAuthenticatedUser(authentication);
            notificationService.notifyTaskCompleted(saved, actor);
        }

        Client client = accessService.findClientById(saved.getNode().getClientId());
        return mapSingle(saved, client.getClientName(), false, now);
    }

    @Transactional
    public TaskResponse updateTaskPriority(
            Long taskId,
            TaskPriorityRequest request,
            Authentication authentication
    ) {
        Task task = findTaskById(taskId);
        assertCanManageTask(task, authentication);

        TaskPriority prev = task.getPriority();
        TaskPriority next = request.priority();
        task.setPriority(next);
        Task saved = taskRepository.save(task);

        if (prev != next) {
            if (next == TaskPriority.HIGH) {
                notificationService.notifyTaskPriorityHigh(saved, prev);
            } else if (next == TaskPriority.URGENT) {
                notificationService.notifyTaskPriorityUrgent(saved, prev);
            }
        }

        Client client = accessService.findClientById(saved.getNode().getClientId());
        return mapSingle(saved, client.getClientName(), false, LocalDateTime.now());
    }

    @Transactional
    public TaskResponse reassignTask(
            Long taskId,
            TaskAssignRequest request,
            Authentication authentication
    ) {
        Task task = findTaskById(taskId);
        assertCanManageTask(task, authentication);

        if (task.getStatus() == TaskStatus.COMPLETED || task.getStatus() == TaskStatus.CANCELLED) {
            throw new IllegalArgumentException("Cannot reassign a completed or cancelled task");
        }

        EmployeeProfile newAssignee = accessService.resolveActiveEmployee(request.assignedToId());
        String comment = accessService.trimOrNull(request.comment());
        boolean sameAssignee = task.getAssignedTo().getId().equals(newAssignee.getId());
        boolean wasOverdue = task.getStatus() == TaskStatus.OVERDUE || task.isOverdueEscalated();

        if (sameAssignee && comment == null && !wasOverdue && request.newDueAt() == null) {
            throw new IllegalArgumentException(
                    "Please select another employee or enter a comment when re-issuing this task."
            );
        }

        if (wasOverdue && comment == null) {
            throw new IllegalArgumentException(
                    "A comment is required when taking action on an overdue task."
            );
        }

        LocalDateTime now = LocalDateTime.now();
        if (request.newDueAt() != null) {
            validateTaskTimes(task.getStartAt(), request.newDueAt());
            task.setDueAt(request.newDueAt());
            List<HierarchyResource> taskResources = resourceRepository.findAllByNodeId(task.getId());
            if (!taskResources.isEmpty()) {
                for (HierarchyResource resource : taskResources) {
                    resource.setExpiryAt(request.newDueAt());
                }
                resourceRepository.saveAll(taskResources);
            }
        }

        task.setAssignedTo(newAssignee);
        if (comment != null) {
            task.setAssignmentComment(comment);
        }
        if (wasOverdue) {
            task.setOverdueEscalated(false);
            task.setStatus(sameAssignee ? TaskStatus.IN_PROGRESS : TaskStatus.NOT_STARTED);
            if (request.newDueAt() != null && request.newDueAt().isAfter(now)) {
                task.setPriority(TaskPriority.MEDIUM);
            }
        }

        Task saved = taskRepository.save(task);
        notificationService.resolveActionNotifications(
                "TASK",
                saved.getId(),
                NotificationType.TASK_OVERDUE_ESCALATION
        );

        User actor = accessService.getAuthenticatedUser(authentication);
        notificationService.notifyAssignment(
                newAssignee.getUser(),
                actor,
                NotificationType.TASK_ASSIGNED,
                wasOverdue ? "Overdue Task Re-issued" : "Task",
                saved.getTitle(),
                "TASK",
                saved.getId(),
                comment
        );

        Client client = accessService.findClientById(saved.getNode().getClientId());
        return mapSingle(saved, client.getClientName(), false, now);
    }

    public Task findTaskById(Long taskId) {
        return taskRepository.findById(taskId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Task not found with ID: " + taskId
                ));
    }

    public boolean isTaskLockedForAssignee(Task task, Long currentUserId, Long profileId, LocalDateTime now) {
        return shouldMaskForAssignee(task, currentUserId, profileId, now);
    }

    private boolean canViewTask(
            Task task,
            Long currentUserId,
            Long profileId,
            boolean isManagerOrLead,
            Map<Long, Boolean> branchCache,
            Map<Long, Boolean> subordinateCache
    ) {
        if (task.getAssignedTo().getId().equals(profileId)) {
            return true;
        }
        if (!isManagerOrLead) {
            return false;
        }
        if (task.getCreatedBy().getId().equals(currentUserId)) {
            return true;
        }

        Long assigneeId = task.getAssignedTo().getId();
        boolean isSub = subordinateCache.computeIfAbsent(
                assigneeId,
                id -> accessService.isSubordinate(task.getAssignedTo(), profileId)
        );
        if (isSub) {
            return true;
        }

        Long parentId = task.getNode().getParent().getId();
        return branchCache.computeIfAbsent(
                parentId,
                id -> accessService.canManageBranch(task.getNode().getParent(), profileId)
        );
    }

    private void assertCanManageTask(Task task, Authentication authentication) {
        if (accessService.isAdmin(authentication)) {
            return;
        }
        Long currentUserId = accessService.getPrincipal(authentication).getId();
        Long profileId = accessService.getCurrentProfile(authentication).getId();
        if (!canManageTaskCheck(task, currentUserId, profileId)) {
            throw new AccessDeniedException(
                    "You do not have permission to manage this task"
            );
        }
    }

    private boolean canManageTaskCheck(Task task, Long currentUserId, Long profileId) {
        if (task.getCreatedBy().getId().equals(currentUserId)) {
            return true;
        }
        if (accessService.isSubordinate(task.getAssignedTo(), profileId)) {
            return true;
        }
        return accessService.canManageBranch(task.getNode().getParent(), profileId);
    }

    private boolean shouldMaskForAssignee(
            Task task,
            Long currentUserId,
            Long profileId,
            LocalDateTime now
    ) {
        if (!isLocked(task, now)) {
            return false;
        }
        if (task.getCreatedBy().getId().equals(currentUserId)) {
            return false;
        }
        if (profileId != null && (accessService.isSubordinate(task.getAssignedTo(), profileId)
                || accessService.canManageBranch(task.getNode().getParent(), profileId))) {
            return false;
        }
        return profileId != null && task.getAssignedTo().getId().equals(profileId);
    }

    private boolean isLocked(Task task, LocalDateTime now) {
        return task.getStartAt() != null && now.isBefore(task.getStartAt());
    }

    private List<TaskResponse> mapList(
            List<Task> tasks,
            Long profileId,
            Long currentUserId,
            boolean isAdmin,
            LocalDateTime now
    ) {
        if (tasks.isEmpty()) {
            return List.of();
        }
        Set<Long> clientIds = tasks.stream()
                .map(t -> t.getNode().getClientId())
                .collect(Collectors.toSet());

        Map<Long, String> clientNamesById = clientRepository.findAllById(clientIds).stream()
                .collect(Collectors.toMap(Client::getId, Client::getClientName));

        Map<Long, String> creatorNameCache = new HashMap<>();

        return tasks.stream()
                .map(t -> {
                    boolean mask = !isAdmin && shouldMaskForAssignee(t, currentUserId, profileId, now);
                    String assignedByName = resolveCreatorName(t.getCreatedBy(), creatorNameCache);
                    return mapToResponse(
                            t,
                            clientNamesById.getOrDefault(t.getNode().getClientId(), ""),
                            assignedByName,
                            mask,
                            now
                    );
                })
                .toList();
    }

    private TaskResponse mapSingle(
            Task task,
            String clientName,
            boolean maskDescription,
            LocalDateTime now
    ) {
        String assignedByName = resolveCreatorName(task.getCreatedBy(), new HashMap<>());
        return mapToResponse(task, clientName, assignedByName, maskDescription, now);
    }

    private String resolveCreatorName(User creator, Map<Long, String> cache) {
        return cache.computeIfAbsent(
                creator.getId(),
                uid -> employeeProfileRepository.findByUser_Id(uid)
                        .map(EmployeeProfile::getFullName)
                        .orElse(creator.getUsername())
        );
    }

    private void validateTaskTimes(LocalDateTime startAt, LocalDateTime dueAt) {
        if (startAt != null && dueAt != null && dueAt.isBefore(startAt)) {
            throw new IllegalArgumentException("Due date/time cannot be before start date/time");
        }
    }

    private boolean isOverdue(Task task, LocalDateTime now) {
        if (task.getStatus() == TaskStatus.COMPLETED || task.getStatus() == TaskStatus.CANCELLED) {
            return false;
        }
        if (task.getStatus() == TaskStatus.OVERDUE) {
            return true;
        }
        return task.getDueAt() != null && task.getDueAt().isBefore(now);
    }

    private TaskResponse mapToResponse(
            Task task,
            String clientName,
            String assignedByName,
            boolean maskDescription,
            LocalDateTime now
    ) {
        HierarchyNode node = task.getNode();
        HierarchyNode parent = node.getParent();

        return new TaskResponse(
                task.getId(),
                parent.getId(),
                parent.getNodeType(),
                node.getClientId(),
                clientName,
                task.getTitle(),
                maskDescription ? null : task.getDescription(),
                maskDescription ? null : task.getAssignmentComment(),
                task.getAssignedTo().getId(),
                task.getAssignedTo().getFullName(),
                task.getCreatedBy().getId(),
                task.getCreatedBy().getUsername(),
                assignedByName,
                task.getStartAt(),
                task.getDueAt(),
                task.getPriority(),
                task.getStatus(),
                isLocked(task, now),
                isOverdue(task, now),
                task.getCompletedAt(),
                task.getCreatedAt(),
                task.getUpdatedAt()
        );
    }
}