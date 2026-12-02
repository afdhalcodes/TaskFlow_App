package com.project.taskflowback.repository;

import com.project.taskflowback.model.Notification;
import com.project.taskflowback.model.NotificationType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface NotificationRepository extends JpaRepository<Notification, Long> {

    List<Notification> findByRecipient_IdOrderByCreatedAtDesc(Long userId);

    List<Notification> findByRecipient_IdAndReadFalseOrderByCreatedAtDesc(Long userId);

    long countByRecipient_IdAndReadFalse(Long userId);

    long countByRecipient_IdAndActionRequiredTrueAndActionTakenFalse(Long userId);

    List<Notification> findByReferenceTypeAndReferenceIdAndType(
            String referenceType,
            Long referenceId,
            NotificationType type
    );
}