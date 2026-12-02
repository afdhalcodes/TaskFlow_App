package com.project.taskflowback.service;

import com.project.taskflowback.dto.notification.NotificationCountResponse;
import com.project.taskflowback.dto.notification.NotificationResponse;
import org.springframework.http.MediaType;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

@Service
public class NotificationSseService {

    private static final long EMITTER_TIMEOUT_MS = 30 * 60 * 1000L; // 30 minutes
    private static final int MAX_EMITTERS_PER_USER = 5;

    private final Map<Long, CopyOnWriteArrayList<SseEmitter>> emittersByUser =
            new ConcurrentHashMap<>();

    public SseEmitter subscribe(Long userId, NotificationCountResponse initialCounts) {
        SseEmitter emitter = new SseEmitter(EMITTER_TIMEOUT_MS);
        CopyOnWriteArrayList<SseEmitter> list =
                emittersByUser.computeIfAbsent(userId, k -> new CopyOnWriteArrayList<>());

        // Cap open emitters per user to prevent stale tab accumulation
        while (list.size() >= MAX_EMITTERS_PER_USER) {
            SseEmitter oldest = list.remove(0);
            try {
                oldest.complete();
            } catch (Exception ignored) {
                // Already closed
            }
        }

        list.add(emitter);

        emitter.onCompletion(() -> removeEmitter(userId, emitter));
        emitter.onTimeout(() -> {
            removeEmitter(userId, emitter);
            try {
                emitter.complete();
            } catch (Exception ignored) {
                // Already closed
            }
        });
        emitter.onError(ex -> removeEmitter(userId, emitter));

        // Send initial counts immediately so badge updates without polling
        sendToEmitter(userId, emitter, "unread-count", initialCounts);

        return emitter;
    }

    public void pushNotification(
            Long userId,
            NotificationResponse notification,
            NotificationCountResponse updatedCounts
    ) {
        broadcast(userId, "notification", notification);
        if (updatedCounts != null) {
            broadcast(userId, "unread-count", updatedCounts);
        }
    }

    public void pushUnreadCount(Long userId, NotificationCountResponse updatedCounts) {
        if (updatedCounts != null) {
            broadcast(userId, "unread-count", updatedCounts);
        }
    }

    @Scheduled(fixedDelay = 25000)
    public void sendHeartbeat() {
        for (Map.Entry<Long, CopyOnWriteArrayList<SseEmitter>> entry : emittersByUser.entrySet()) {
            Long userId = entry.getKey();
            for (SseEmitter emitter : entry.getValue()) {
                sendToEmitter(userId, emitter, "ping", "keepalive");
            }
        }
    }

    private void broadcast(Long userId, String eventName, Object payload) {
        List<SseEmitter> list = emittersByUser.get(userId);
        if (list == null || list.isEmpty()) {
            return;
        }
        for (SseEmitter emitter : list) {
            sendToEmitter(userId, emitter, eventName, payload);
        }
    }

    private void sendToEmitter(Long userId, SseEmitter emitter, String eventName, Object payload) {
        try {
            emitter.send(
                    SseEmitter.event()
                            .name(eventName)
                            .data(payload, MediaType.APPLICATION_JSON)
            );
        } catch (IOException | IllegalStateException ex) {
            removeEmitter(userId, emitter);
            try {
                emitter.complete();
            } catch (Exception ignored) {
                // Already closed
            }
        }
    }

    private void removeEmitter(Long userId, SseEmitter emitter) {
        CopyOnWriteArrayList<SseEmitter> list = emittersByUser.get(userId);
        if (list != null) {
            list.remove(emitter);
            if (list.isEmpty()) {
                emittersByUser.remove(userId, list);
            }
        }
    }
}