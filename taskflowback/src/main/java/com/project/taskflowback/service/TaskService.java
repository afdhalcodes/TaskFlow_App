package com.project.taskflowback.service;

import com.project.taskflowback.dto.task.*;
import com.project.taskflowback.exception.ResourceNotFoundException;
import com.project.taskflowback.model.*;
import com.project.taskflowback.model.security.User;
import com.project.taskflowback.repository.ClientRepository;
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
    private final HierarchyNodeService hierarchyNodeService;
    private final HierarchyAccessService accessService;

    public TaskService(
            TaskRepository taskRepository,
            ClientRepository clientRepository,
            HierarchyNodeService hierarchyNodeService,
            HierarchyAccessService accessService
    ) {
        this.taskRepository = taskRepository;
        this.clientRepository = clientRepository;
        this.hierarchyNodeService = hierarchyNodeService;
        this.accessService = accessService;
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

        Task task = new Task();
        task.setNode(node);
        task.setTitle(request.title().trim());
        task.setDescription(accessService.trimOrNull(request.description()));
        task.setAssignedTo(assignee);
        task.setCreatedBy(createdBy);
        task.setStartAt(request.startAt());
        task.setDueAt(request.dueAt());
        task.setPriority(request.priority() != null ? request.priority() : TaskPriority.MEDIUM);

        return mapToResponse(taskRepository.save(task), client.getClientName(), LocalDateTime.now());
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
        List<Task> visible;

        if (admin) {
            visible = all;
        } else {
            Long profileId = accessService.getCurrentProfile(authentication).getId();
            boolean hasManagerOrLeadRole = accessService.getUserRoles(authentication).stream()
                    .anyMatch(r -> r == com.project.taskflowback.model.security.RoleName.ROLE_MANAGER
                            || r == com.project.taskflowback.model.security.RoleName.ROLE_TEAM_LEAD);

            Map<Long, Boolean> branchCache = new HashMap<>();
            visible = all.stream()
                    .filter(t -> {
                        if (t.getAssignedTo().getId().equals(profileId)) {
                            return true;
                        }
                        if (!hasManagerOrLeadRole) {
                            return false;
                        }
                        Long pId = t.getNode().getParent().getId();
                        return branchCache.computeIfAbsent(
                                pId,
                                id -> accessService.canManageBranch(t.getNode().getParent(), profileId)
                        );
                    })
                    .toList();
        }

        List<Task> filtered = overdueOnly
                ? visible.stream().filter(t -> isOverdue(t, now)).toList()
                : visible;

        return mapList(filtered, now);
    }

    @Transactional(readOnly = true)
    public List<TaskResponse> getMyTasks(
            TaskStatus status,
            TaskPriority priority,
            boolean overdueOnly,
            Authentication authentication
    ) {
        Long profileId = accessService.getCurrentProfile(authentication).getId();
        LocalDateTime now = LocalDateTime.now();

        List<Task> mine = taskRepository.findAssignedToEmployee(profileId, status, priority);
        List<Task> filtered = overdueOnly
                ? mine.stream().filter(t -> isOverdue(t, now)).toList()
                : mine;

        return mapList(filtered, now);
    }

    @Transactional(readOnly = true)
    public TaskResponse getTaskById(Long taskId, Authentication authentication) {
        Task task = findTaskById(taskId);
        if (!accessService.isAdmin(authentication)) {
            Long profileId = accessService.getCurrentProfile(authentication).getId();
            boolean isAssignee = task.getAssignedTo().getId().equals(profileId);
            if (!isAssignee && !accessService.canManageBranch(task.getNode().getParent(), authentication)) {
                throw new AccessDeniedException("You do not have permission to view this task");
            }
        }
        Client client = accessService.findClientById(task.getNode().getClientId());
        return mapToResponse(task, client.getClientName(), LocalDateTime.now());
    }

    @Transactional
    public TaskResponse updateTask(
            Long taskId,
            TaskUpdateRequest request,
            Authentication authentication
    ) {
        Task task = findTaskById(taskId);
        accessService.assertCanManageBranch(task.getNode().getParent(), authentication);
        validateTaskTimes(request.startAt(), request.dueAt());

        task.setTitle(request.title().trim());
        task.setDescription(accessService.trimOrNull(request.description()));
        task.setStartAt(request.startAt());
        task.setDueAt(request.dueAt());

        Client client = accessService.findClientById(task.getNode().getClientId());
        return mapToResponse(taskRepository.save(task), client.getClientName(), LocalDateTime.now());
    }

    @Transactional
    public TaskResponse startTask(Long taskId, Authentication authentication) {
        Task task = findTaskById(taskId);

        if (!accessService.isAdmin(authentication)) {
            Long profileId = accessService.getCurrentProfile(authentication).getId();
            boolean isAssignee = task.getAssignedTo().getId().equals(profileId);
            if (!isAssignee && !accessService.canManageBranch(task.getNode().getParent(), authentication)) {
                throw new AccessDeniedException(
                        "Only the assigned employee or branch manager can start this task"
                );
            }
        }

        if (task.getStatus() != TaskStatus.NOT_STARTED
                && task.getStatus() != TaskStatus.REVISION_REQUIRED) {
            throw new IllegalArgumentException(
                    "Task can only be started when status is NOT_STARTED or REVISION_REQUIRED"
            );
        }

        task.setStatus(TaskStatus.IN_PROGRESS);
        Client client = accessService.findClientById(task.getNode().getClientId());
        return mapToResponse(taskRepository.save(task), client.getClientName(), LocalDateTime.now());
    }

    @Transactional
    public TaskResponse updateTaskStatus(
            Long taskId,
            TaskStatusRequest request,
            Authentication authentication
    ) {
        Task task = findTaskById(taskId);
        accessService.assertCanManageBranch(task.getNode().getParent(), authentication);

        TaskStatus next = request.status();
        LocalDateTime now = LocalDateTime.now();

        if (next == TaskStatus.COMPLETED) {
            if (task.getCompletedAt() == null) {
                task.setCompletedAt(now);
            }
        } else {
            task.setCompletedAt(null);
        }

        task.setStatus(next);
        Client client = accessService.findClientById(task.getNode().getClientId());
        return mapToResponse(taskRepository.save(task), client.getClientName(), now);
    }

    @Transactional
    public TaskResponse updateTaskPriority(
            Long taskId,
            TaskPriorityRequest request,
            Authentication authentication
    ) {
        Task task = findTaskById(taskId);
        accessService.assertCanManageBranch(task.getNode().getParent(), authentication);

        task.setPriority(request.priority());
        Client client = accessService.findClientById(task.getNode().getClientId());
        return mapToResponse(taskRepository.save(task), client.getClientName(), LocalDateTime.now());
    }

    @Transactional
    public TaskResponse reassignTask(
            Long taskId,
            TaskAssignRequest request,
            Authentication authentication
    ) {
        Task task = findTaskById(taskId);
        accessService.assertCanManageBranch(task.getNode().getParent(), authentication);

        if (task.getStatus() == TaskStatus.COMPLETED || task.getStatus() == TaskStatus.CANCELLED) {
            throw new IllegalArgumentException("Cannot reassign a completed or cancelled task");
        }

        EmployeeProfile newAssignee = accessService.resolveActiveEmployee(request.assignedToId());
        if (task.getAssignedTo().getId().equals(newAssignee.getId())) {
            throw new IllegalArgumentException("This employee is already assigned to the task.");
        }

        task.setAssignedTo(newAssignee);
        Client client = accessService.findClientById(task.getNode().getClientId());
        return mapToResponse(taskRepository.save(task), client.getClientName(), LocalDateTime.now());
    }

    public Task findTaskById(Long taskId) {
        return taskRepository.findById(taskId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Task not found with ID: " + taskId
                ));
    }

    private List<TaskResponse> mapList(List<Task> tasks, LocalDateTime now) {
        if (tasks.isEmpty()) {
            return List.of();
        }
        Set<Long> clientIds = tasks.stream()
                .map(t -> t.getNode().getClientId())
                .collect(Collectors.toSet());

        Map<Long, String> clientNamesById = clientRepository.findAllById(clientIds).stream()
                .collect(Collectors.toMap(Client::getId, Client::getClientName));

        return tasks.stream()
                .map(t -> mapToResponse(
                        t,
                        clientNamesById.getOrDefault(t.getNode().getClientId(), ""),
                        now
                ))
                .toList();
    }

    private void validateTaskTimes(LocalDateTime startAt, LocalDateTime dueAt) {
        if (startAt != null && dueAt != null && dueAt.isBefore(startAt)) {
            throw new IllegalArgumentException("Due date/time cannot be before start date/time");
        }
    }

    private boolean isOverdue(Task task, LocalDateTime now) {
        return task.getDueAt() != null
                && task.getDueAt().isBefore(now)
                && task.getStatus() != TaskStatus.COMPLETED
                && task.getStatus() != TaskStatus.CANCELLED;
    }

    private TaskResponse mapToResponse(Task task, String clientName, LocalDateTime now) {
        HierarchyNode node = task.getNode();
        HierarchyNode parent = node.getParent();

        return new TaskResponse(
                task.getId(),
                parent.getId(),
                parent.getNodeType(),
                node.getClientId(),
                clientName,
                task.getTitle(),
                task.getDescription(),
                task.getAssignedTo().getId(),
                task.getAssignedTo().getFullName(),
                task.getCreatedBy().getId(),
                task.getCreatedBy().getUsername(),
                task.getStartAt(),
                task.getDueAt(),
                task.getPriority(),
                task.getStatus(),
                isOverdue(task, now),
                task.getCompletedAt(),
                task.getCreatedAt(),
                task.getUpdatedAt()
        );
    }
}