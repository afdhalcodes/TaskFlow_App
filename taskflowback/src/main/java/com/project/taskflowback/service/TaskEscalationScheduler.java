package com.project.taskflowback.service;

import com.project.taskflowback.model.*;
import com.project.taskflowback.repository.TaskRepository;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

@Service
public class TaskEscalationScheduler {

    private static final Set<TaskStatus> TERMINAL_STATUSES = Set.of(
            TaskStatus.COMPLETED,
            TaskStatus.CANCELLED
    );

    private final TaskRepository taskRepository;
    private final EscalationSettingsService settingsService;
    private final NotificationService notificationService;

    public TaskEscalationScheduler(
            TaskRepository taskRepository,
            EscalationSettingsService settingsService,
            NotificationService notificationService
    ) {
        this.taskRepository = taskRepository;
        this.settingsService = settingsService;
        this.notificationService = notificationService;
    }

    @Scheduled(fixedDelayString = "${taskflow.escalation.check-interval-ms:30000}")
    @Transactional
    public void evaluateTasks() {
        List<Task> activeTasks = taskRepository.findActiveTasksForScheduler(TERMINAL_STATUSES);
        if (activeTasks.isEmpty()) {
            return;
        }

        EscalationSettings settings = settingsService.getOrCreateEntity();
        int highPct = settings.getHighThresholdPercent();
        int urgentPct = settings.getUrgentThresholdPercent();
        LocalDateTime now = LocalDateTime.now();

        List<Task> dirty = new ArrayList<>();

        for (Task task : activeTasks) {
            boolean changed = false;

            // 1. Scheduled task unlock notification
            if (!task.isUnlockNotified()
                    && task.getStartAt() != null
                    && !now.isBefore(task.getStartAt())) {
                task.setUnlockNotified(true);
                changed = true;
                notificationService.notifyTaskUnlocked(task);
            }

            // Do not escalate priority/overdue while already waiting in review
            if (task.getStatus() == TaskStatus.IN_REVIEW || task.getDueAt() == null) {
                if (changed) dirty.add(task);
                continue;
            }

            // 2. Time expired -> OVERDUE escalation
            if (now.isAfter(task.getDueAt())) {
                if (!task.isOverdueEscalated() || task.getStatus() != TaskStatus.OVERDUE) {
                    TaskPriority prevPriority = task.getPriority();
                    task.setStatus(TaskStatus.OVERDUE);
                    task.setOverdueEscalated(true);
                    changed = true;
                    notificationService.notifyTaskOverdueEscalation(task, prevPriority);
                }
                if (changed) dirty.add(task);
                continue;
            }

            // 3. Elapsed percentage priority progression (MEDIUM -> HIGH -> URGENT)
            LocalDateTime windowStart = task.getStartAt() != null
                    ? task.getStartAt()
                    : task.getCreatedAt();
            if (windowStart == null || !task.getDueAt().isAfter(windowStart)) {
                if (changed) dirty.add(task);
                continue;
            }

            long totalMillis = Duration.between(windowStart, task.getDueAt()).toMillis();
            long elapsedMillis = Duration.between(windowStart, now).toMillis();

            if (totalMillis > 0 && elapsedMillis >= 0) {
                double elapsedPercent = (elapsedMillis * 100.0) / totalMillis;
                TaskPriority current = task.getPriority();

                if (elapsedPercent >= urgentPct
                        && (current == TaskPriority.MEDIUM || current == TaskPriority.HIGH)) {
                    task.setPriority(TaskPriority.URGENT);
                    changed = true;
                    notificationService.notifyTaskPriorityUrgent(task, current);
                } else if (elapsedPercent >= highPct && current == TaskPriority.MEDIUM) {
                    task.setPriority(TaskPriority.HIGH);
                    changed = true;
                    notificationService.notifyTaskPriorityHigh(task, current);
                }
            }

            if (changed) {
                dirty.add(task);
            }
        }

        if (!dirty.isEmpty()) {
            taskRepository.saveAll(dirty);
        }
    }
}