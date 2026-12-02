package com.project.taskflowback.repository;

import com.project.taskflowback.model.EscalationSettings;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface EscalationSettingsRepository extends JpaRepository<EscalationSettings, Long> {
}