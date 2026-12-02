package com.project.taskflowback.service;

import com.project.taskflowback.dto.notification.NotificationCountResponse;
import com.project.taskflowback.dto.notification.NotificationResponse;
import com.project.taskflowback.exception.ResourceNotFoundException;
import com.project.taskflowback.model.*;
import com.project.taskflowback.model.security.RoleName;
import com.project.taskflowback.model.security.User;
import com.project.taskflowback.repository.*;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.*;

@Service
public class NotificationService {

    private final NotificationRepository notificationRepository;
    private final EmployeeProfileRepository employeeProfileRepository;
    private final ClientRepository clientRepository;
    private final CampaignRepository campaignRepository;
    private final ProjectRepository projectRepository;
    private final DeliverableRepository deliverableRepository;
    private final HierarchyAccessService accessService;
    private final NotificationSseService notificationSseService;

    public NotificationService(
            NotificationRepository notificationRepository,
            EmployeeProfileRepository employeeProfileRepository,
            ClientRepository clientRepository,
            CampaignRepository campaignRepository,
            ProjectRepository projectRepository,
            DeliverableRepository deliverableRepository,
            HierarchyAccessService accessService,
            NotificationSseService notificationSseService
    ) {
        this.notificationRepository = notificationRepository;
        this.employeeProfileRepository = employeeProfileRepository;
        this.clientRepository = clientRepository;
        this.campaignRepository = campaignRepository;
        this.projectRepository = projectRepository;
        this.deliverableRepository = deliverableRepository;
        this.accessService = accessService;
        this.notificationSseService = notificationSseService;
    }

    @Transactional(readOnly = true)
    public List<NotificationResponse> getMyNotifications(
            boolean unreadOnly,
            Authentication authentication
    ) {
        Long userId = accessService.getPrincipal(authentication).getId();
        List<Notification> list = unreadOnly
                ? notificationRepository.findByRecipient_IdAndReadFalseOrderByCreatedAtDesc(userId)
                : notificationRepository.findByRecipient_IdOrderByCreatedAtDesc(userId);

        return list.stream().map(this::mapToResponse).toList();
    }

    @Transactional(readOnly = true)
    public NotificationCountResponse getUnreadCount(Authentication authentication) {
        Long userId = accessService.getPrincipal(authentication).getId();
        return loadCountsForUser(userId);
    }

    @Transactional
    public NotificationResponse markAsRead(Long notificationId, Authentication authentication) {
        Notification notification = notificationRepository.findById(notificationId)
                .orElseThrow(() -> new ResourceNotFoundException("Notification not found"));

        Long userId = accessService.getPrincipal(authentication).getId();
        if (!notification.getRecipient().getId().equals(userId)) {
            throw new AccessDeniedException("You cannot modify this notification");
        }

        notification.setRead(true);
        Notification saved = notificationRepository.save(notification);
        runAfterCommit(() -> notificationSseService.pushUnreadCount(userId, loadCountsForUser(userId)));
        return mapToResponse(saved);
    }

    @Transactional
    public void markAllAsRead(Authentication authentication) {
        Long userId = accessService.getPrincipal(authentication).getId();
        List<Notification> unread =
                notificationRepository.findByRecipient_IdAndReadFalseOrderByCreatedAtDesc(userId);
        if (unread.isEmpty()) {
            return;
        }
        for (Notification n : unread) {
            n.setRead(true);
        }
        notificationRepository.saveAll(unread);
        runAfterCommit(() -> notificationSseService.pushUnreadCount(userId, loadCountsForUser(userId)));
    }

    @Transactional
    public void resolveActionNotifications(
            String referenceType,
            Long referenceId,
            NotificationType type
    ) {
        List<Notification> items = notificationRepository
                .findByReferenceTypeAndReferenceIdAndType(referenceType, referenceId, type);
        if (items.isEmpty()) {
            return;
        }
        Set<Long> affectedUsers = new LinkedHashSet<>();
        for (Notification n : items) {
            n.setActionTaken(true);
            n.setRead(true);
            affectedUsers.add(n.getRecipient().getId());
        }
        notificationRepository.saveAll(items);

        runAfterCommit(() -> {
            for (Long uid : affectedUsers) {
                notificationSseService.pushUnreadCount(uid, loadCountsForUser(uid));
            }
        });
    }

    @Transactional
    public void send(
            User recipient,
            NotificationType type,
            String title,
            String message,
            String referenceType,
            Long referenceId,
            boolean actionRequired,
            String actorName
    ) {
        if (recipient == null || !recipient.isEnabled()) {
            return;
        }
        Notification n = new Notification();
        n.setRecipient(recipient);
        n.setType(type);
        n.setTitle(truncate(title, 200));
        n.setMessage(truncate(message, 1000));
        n.setReferenceType(referenceType);
        n.setReferenceId(referenceId);
        n.setActionRequired(actionRequired);
        n.setActorName(actorName);
        Notification saved = notificationRepository.save(n);

        Long recipientId = recipient.getId();
        NotificationResponse payload = mapToResponse(saved);
        runAfterCommit(() -> notificationSseService.pushNotification(
                recipientId,
                payload,
                loadCountsForUser(recipientId)
        ));
    }

    @Transactional
    public void notifyAdminsProfileChangeRequest(ProfileChangeRequest req) {
        List<EmployeeProfile> admins = employeeProfileRepository
                .findDistinctByUser_Roles_RoleNameIn(Set.of(RoleName.ROLE_ADMIN));
        String requesterName = req.getEmployee().getFullName();
        for (EmployeeProfile admin : admins) {
            send(
                    admin.getUser(),
                    NotificationType.PROFILE_CHANGE_REQUEST,
                    "Profile Change Request: " + requesterName,
                    requesterName + " requested profile updates (" + summarizeProfileReq(req) + "). Review to approve or request a correction.",
                    "PROFILE_CHANGE_REQUEST",
                    req.getId(),
                    true,
                    requesterName
            );
        }
    }

    @Transactional
    public void notifyProfileChangeDecision(ProfileChangeRequest req, boolean approved, String reviewerName) {
        NotificationType type = approved
                ? NotificationType.PROFILE_CHANGE_APPROVED
                : NotificationType.PROFILE_CHANGE_DECLINED;
        String title = approved
                ? "Profile Change Approved"
                : "Profile Correction Requested";
        String msg = approved
                ? "Your profile update request was approved by " + reviewerName + "."
                : "Your profile update request was declined by " + reviewerName
                + (req.getReviewComment() != null ? ". Requested correction: " + req.getReviewComment() : ".");

        send(
                req.getEmployee().getUser(),
                type,
                title,
                msg,
                "PROFILE_CHANGE_REQUEST",
                req.getId(),
                false,
                reviewerName
        );
    }

    @Transactional
    public void notifyAssignment(
            User assignee,
            User actor,
            NotificationType type,
            String itemLabel,
            String itemName,
            String referenceType,
            Long referenceId,
            String comment
    ) {
        if (assignee == null) {
            return;
        }
        if (actor != null && actor.getId().equals(assignee.getId()) && comment == null) {
            return;
        }
        String actorName = actor != null ? resolveDisplayName(actor) : "System";
        String msg = actorName + " assigned you to " + itemLabel + " \"" + itemName + "\"."
                + (comment != null && !comment.isBlank() ? " Note: " + comment : "");
        send(
                assignee,
                type,
                "Assigned to " + itemLabel + ": " + itemName,
                msg,
                referenceType,
                referenceId,
                false,
                actorName
        );
    }

    @Transactional
    public void notifyTaskUnlocked(Task task) {
        send(
                task.getAssignedTo().getUser(),
                NotificationType.TASK_UNLOCKED,
                "Task Unlocked: " + task.getTitle(),
                "Your scheduled task \"" + task.getTitle() + "\" and its attached resources are now unlocked.",
                "TASK",
                task.getId(),
                false,
                "System"
        );
    }

    @Transactional
    public void notifyTaskPriorityHigh(Task task, TaskPriority previousPriority) {
        send(
                task.getAssignedTo().getUser(),
                NotificationType.TASK_PRIORITY_HIGH,
                "Priority Elevated to HIGH: " + task.getTitle(),
                "Task \"" + task.getTitle() + "\" moved from " + previousPriority + " to HIGH priority.",
                "TASK",
                task.getId(),
                false,
                "System"
        );
    }

    @Transactional
    public void notifyTaskPriorityUrgent(Task task, TaskPriority previousPriority) {
        String title = "URGENT Priority Alert: " + task.getTitle();
        String empMsg = "Task \"" + task.getTitle() + "\" escalated from " + previousPriority
                + " to URGENT priority. Assignee: " + task.getAssignedTo().getFullName() + ".";

        send(
                task.getAssignedTo().getUser(),
                NotificationType.TASK_PRIORITY_URGENT,
                title,
                empMsg,
                "TASK",
                task.getId(),
                false,
                "System"
        );

        for (User supervisor : collectSupervisors(task)) {
            if (!supervisor.getId().equals(task.getAssignedTo().getUser().getId())) {
                send(
                        supervisor,
                        NotificationType.TASK_PRIORITY_URGENT,
                        title,
                        empMsg,
                        "TASK",
                        task.getId(),
                        false,
                        "System"
                );
            }
        }
    }

    @Transactional
    public void notifyTaskOverdueEscalation(Task task, TaskPriority previousPriority) {
        String title = "Task OVERDUE: " + task.getTitle();
        String empMsg = "Task \"" + task.getTitle() + "\" (" + previousPriority
                + ") has passed its due date and is now OVERDUE.";

        send(
                task.getAssignedTo().getUser(),
                NotificationType.TASK_OVERDUE,
                title,
                empMsg,
                "TASK",
                task.getId(),
                false,
                "System"
        );

        User creator = task.getCreatedBy();
        for (User supervisor : collectSupervisors(task)) {
            if (!supervisor.getId().equals(task.getAssignedTo().getUser().getId())
                    && !supervisor.getId().equals(creator.getId())) {
                send(
                        supervisor,
                        NotificationType.TASK_OVERDUE,
                        title,
                        "Task \"" + task.getTitle() + "\" assigned to " + task.getAssignedTo().getFullName()
                                + " moved from " + previousPriority + " to OVERDUE.",
                        "TASK",
                        task.getId(),
                        false,
                        "System"
                );
            }
        }

        send(
                creator,
                NotificationType.TASK_OVERDUE_ESCALATION,
                "Escalation Required (OVERDUE): " + task.getTitle(),
                "Task \"" + task.getTitle() + "\" assigned to " + task.getAssignedTo().getFullName()
                        + " moved from " + previousPriority + " to OVERDUE. Take action to reassign (with comment) to another assignee or the same person.",
                "TASK",
                task.getId(),
                true,
                "System"
        );
    }

    @Transactional
    public void notifyTaskSubmitted(Task task, EmployeeProfile submitter) {
        String actorName = submitter.getFullName();
        Set<Long> notified = new HashSet<>();

        User creator = task.getCreatedBy();
        if (creator != null && notified.add(creator.getId())) {
            send(
                    creator,
                    NotificationType.TASK_SUBMITTED,
                    "Work Submitted for Review: " + task.getTitle(),
                    actorName + " submitted work for \"" + task.getTitle() + "\".",
                    "TASK",
                    task.getId(),
                    false,
                    actorName
            );
        }

        for (User sup : collectSupervisors(task)) {
            if (!sup.getId().equals(submitter.getUser().getId()) && notified.add(sup.getId())) {
                send(
                        sup,
                        NotificationType.TASK_SUBMITTED,
                        "Work Submitted for Review: " + task.getTitle(),
                        actorName + " submitted work for \"" + task.getTitle() + "\".",
                        "TASK",
                        task.getId(),
                        false,
                        actorName
                );
            }
        }
    }

    @Transactional
    public void notifyTaskReviewed(Task task, ReviewStatus decision, String comment, EmployeeProfile reviewer) {
        String actorName = reviewer.getFullName();
        NotificationType type = decision == ReviewStatus.APPROVED
                ? NotificationType.TASK_APPROVED
                : NotificationType.TASK_REVISION_REQUIRED;
        String title = decision == ReviewStatus.APPROVED
                ? "Submission Approved: " + task.getTitle()
                : "Revision Requested: " + task.getTitle();
        String msg = decision == ReviewStatus.APPROVED
                ? actorName + " approved your submission for \"" + task.getTitle() + "\"."
                + (comment != null ? " Comment: " + comment : "")
                : actorName + " requested revisions on \"" + task.getTitle() + "\": " + comment;

        send(
                task.getAssignedTo().getUser(),
                type,
                title,
                msg,
                "TASK",
                task.getId(),
                false,
                actorName
        );

        if (decision == ReviewStatus.APPROVED) {
            notifyTaskCompleted(task, reviewer.getUser());
        }
    }

    @Transactional
    public void notifyTaskCompleted(Task task, User completedBy) {
        String actorName = completedBy != null ? resolveDisplayName(completedBy) : "System";
        Long actorId = completedBy != null ? completedBy.getId() : null;
        Long assigneeUserId = task.getAssignedTo() != null && task.getAssignedTo().getUser() != null
                ? task.getAssignedTo().getUser().getId()
                : null;

        Set<Long> notified = new HashSet<>();
        String title = "Task Completed: " + task.getTitle();
        String msg = "Task \"" + task.getTitle() + "\" (Assignee: " + task.getAssignedTo().getFullName()
                + ") was marked COMPLETED by " + actorName + ".";

        // Notify the Task Creator (Admin, Manager, or Lead)
        User creator = task.getCreatedBy();
        if (creator != null
                && !creator.getId().equals(actorId)
                && !creator.getId().equals(assigneeUserId)
                && notified.add(creator.getId())) {
            send(
                    creator,
                    NotificationType.TASK_COMPLETED,
                    title,
                    msg,
                    "TASK",
                    task.getId(),
                    false,
                    actorName
            );
        }

        // Notify active Admins when someone else completes a task
        List<EmployeeProfile> admins = employeeProfileRepository
                .findDistinctByUser_Roles_RoleNameIn(Set.of(RoleName.ROLE_ADMIN));
        for (EmployeeProfile admin : admins) {
            User adminUser = admin.getUser();
            if (adminUser != null
                    && !adminUser.getId().equals(actorId)
                    && !adminUser.getId().equals(assigneeUserId)
                    && notified.add(adminUser.getId())) {
                send(
                        adminUser,
                        NotificationType.TASK_COMPLETED,
                        title,
                        msg,
                        "TASK",
                        task.getId(),
                        false,
                        actorName
                );
            }
        }
    }

    @Transactional
    public void notifyNodeStatusChange(
            User targetManager,
            User actor,
            String nodeTypeLabel,
            String nodeName,
            String newStatus,
            String referenceType,
            Long referenceId
    ) {
        if (targetManager == null) {
            return;
        }
        if (actor != null && actor.getId().equals(targetManager.getId())) {
            return;
        }
        String actorName = actor != null ? resolveDisplayName(actor) : "System";
        send(
                targetManager,
                NotificationType.NODE_STATUS_CHANGED,
                nodeTypeLabel + " Status Updated: " + nodeName,
                actorName + " changed " + nodeTypeLabel.toLowerCase(Locale.ROOT) + " \"" + nodeName
                        + "\" status to " + newStatus.replace('_', ' ') + ".",
                referenceType,
                referenceId,
                false,
                actorName
        );
    }

    private NotificationCountResponse loadCountsForUser(Long userId) {
        return new NotificationCountResponse(
                notificationRepository.countByRecipient_IdAndReadFalse(userId),
                notificationRepository.countByRecipient_IdAndActionRequiredTrueAndActionTakenFalse(userId)
        );
    }

    private void runAfterCommit(Runnable action) {
        if (TransactionSynchronizationManager.isActualTransactionActive()
                && TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    action.run();
                }
            });
        } else {
            action.run();
        }
    }

    private List<User> collectSupervisors(Task task) {
        Map<Long, User> supervisors = new LinkedHashMap<>();

        Set<Long> visited = new HashSet<>();
        EmployeeProfile cursor = task.getAssignedTo().getReportsTo();
        while (cursor != null && visited.add(cursor.getId())) {
            if (cursor.getUser() != null && cursor.getUser().isEnabled()) {
                supervisors.put(cursor.getUser().getId(), cursor.getUser());
            }
            cursor = cursor.getReportsTo();
        }

        HierarchyNode nodeCursor = task.getNode().getParent();
        while (nodeCursor != null) {
            if (nodeCursor.getNodeType() == NodeType.DELIVERABLE) {
                deliverableRepository.findById(nodeCursor.getId())
                        .ifPresent(d -> supervisors.put(d.getManager().getUser().getId(), d.getManager().getUser()));
            } else if (nodeCursor.getNodeType() == NodeType.PROJECT) {
                projectRepository.findById(nodeCursor.getId())
                        .ifPresent(p -> supervisors.put(p.getManager().getUser().getId(), p.getManager().getUser()));
            } else if (nodeCursor.getNodeType() == NodeType.CAMPAIGN) {
                campaignRepository.findById(nodeCursor.getId())
                        .ifPresent(c -> supervisors.put(c.getManager().getUser().getId(), c.getManager().getUser()));
            } else if (nodeCursor.getNodeType() == NodeType.CLIENT) {
                clientRepository.findById(nodeCursor.getId())
                        .ifPresent(cl -> supervisors.put(cl.getManager().getUser().getId(), cl.getManager().getUser()));
            }
            nodeCursor = nodeCursor.getParent();
        }

        return new ArrayList<>(supervisors.values());
    }

    private String resolveDisplayName(User user) {
        return employeeProfileRepository.findByUser_Id(user.getId())
                .map(EmployeeProfile::getFullName)
                .orElse(user.getUsername());
    }

    private String summarizeProfileReq(ProfileChangeRequest req) {
        String desig = req.getDesignation() != null ? req.getDesignation() : "—";
        return "Name: " + req.getFullName() + ", Designation: " + desig;
    }

    private String truncate(String val, int max) {
        if (val == null) return "";
        return val.length() <= max ? val : val.substring(0, max - 3) + "...";
    }

    private NotificationResponse mapToResponse(Notification n) {
        return new NotificationResponse(
                n.getId(),
                n.getType(),
                n.getTitle(),
                n.getMessage(),
                n.getReferenceType(),
                n.getReferenceId(),
                n.isActionRequired(),
                n.isActionTaken(),
                n.isRead(),
                n.getActorName(),
                n.getCreatedAt()
        );
    }
}