package com.project.taskflowback.controller;

import com.project.taskflowback.dto.notification.NotificationCountResponse;
import com.project.taskflowback.dto.notification.NotificationResponse;
import com.project.taskflowback.service.HierarchyAccessService;
import com.project.taskflowback.service.NotificationService;
import com.project.taskflowback.service.NotificationSseService;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.util.List;

@RestController
@RequestMapping("/api/notifications")
public class NotificationController {

    private final NotificationService notificationService;
    private final NotificationSseService notificationSseService;
    private final HierarchyAccessService accessService;

    public NotificationController(
            NotificationService notificationService,
            NotificationSseService notificationSseService,
            HierarchyAccessService accessService
    ) {
        this.notificationService = notificationService;
        this.notificationSseService = notificationSseService;
        this.accessService = accessService;
    }

    @GetMapping
    public ResponseEntity<List<NotificationResponse>> getMyNotifications(
            @RequestParam(defaultValue = "false") boolean unreadOnly,
            Authentication authentication
    ) {
        return ResponseEntity.ok(notificationService.getMyNotifications(unreadOnly, authentication));
    }

    @GetMapping("/unread-count")
    public ResponseEntity<NotificationCountResponse> getUnreadCount(
            Authentication authentication
    ) {
        return ResponseEntity.ok(notificationService.getUnreadCount(authentication));
    }

    @GetMapping(value = "/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter streamNotifications(
            Authentication authentication,
            HttpServletResponse response
    ) {
        response.setHeader("Cache-Control", "no-cache");
        response.setHeader("X-Accel-Buffering", "no");

        Long userId = accessService.getPrincipal(authentication).getId();
        NotificationCountResponse initialCounts = notificationService.getUnreadCount(authentication);
        return notificationSseService.subscribe(userId, initialCounts);
    }

    @PatchMapping("/{id}/read")
    public ResponseEntity<NotificationResponse> markAsRead(
            @PathVariable Long id,
            Authentication authentication
    ) {
        return ResponseEntity.ok(notificationService.markAsRead(id, authentication));
    }

    @PatchMapping("/read-all")
    public ResponseEntity<Void> markAllAsRead(Authentication authentication) {
        notificationService.markAllAsRead(authentication);
        return ResponseEntity.noContent().build();
    }
}