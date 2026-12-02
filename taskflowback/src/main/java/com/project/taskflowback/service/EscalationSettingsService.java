package com.project.taskflowback.service;

import com.project.taskflowback.dto.settings.EscalationSettingsRequest;
import com.project.taskflowback.dto.settings.EscalationSettingsResponse;
import com.project.taskflowback.model.EscalationSettings;
import com.project.taskflowback.repository.EscalationSettingsRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class EscalationSettingsService {

    private final EscalationSettingsRepository repository;
    private final int defaultHighPercent;
    private final int defaultUrgentPercent;

    public EscalationSettingsService(
            EscalationSettingsRepository repository,
            @Value("${taskflow.escalation.high-percent:70}") int defaultHighPercent,
            @Value("${taskflow.escalation.urgent-percent:90}") int defaultUrgentPercent
    ) {
        this.repository = repository;
        this.defaultHighPercent = defaultHighPercent;
        this.defaultUrgentPercent = defaultUrgentPercent;
    }

    @Transactional
    public EscalationSettings getOrCreateEntity() {
        return repository.findById(1L).orElseGet(() -> {
            EscalationSettings settings = new EscalationSettings();
            settings.setId(1L);
            settings.setHighThresholdPercent(defaultHighPercent);
            settings.setUrgentThresholdPercent(defaultUrgentPercent);
            return repository.save(settings);
        });
    }

    @Transactional
    public EscalationSettingsResponse getSettings() {
        return mapToResponse(getOrCreateEntity());
    }

    @Transactional
    public EscalationSettingsResponse updateSettings(EscalationSettingsRequest request) {
        if (request.urgentThresholdPercent() <= request.highThresholdPercent()) {
            throw new IllegalArgumentException(
                    "Urgent threshold percentage must be greater than High threshold percentage"
            );
        }

        EscalationSettings settings = getOrCreateEntity();
        settings.setHighThresholdPercent(request.highThresholdPercent());
        settings.setUrgentThresholdPercent(request.urgentThresholdPercent());
        return mapToResponse(repository.save(settings));
    }

    private EscalationSettingsResponse mapToResponse(EscalationSettings s) {
        return new EscalationSettingsResponse(
                s.getHighThresholdPercent(),
                s.getUrgentThresholdPercent(),
                s.getUpdatedAt()
        );
    }
}