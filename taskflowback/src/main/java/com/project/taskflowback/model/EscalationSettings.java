package com.project.taskflowback.model;

import jakarta.persistence.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "escalation_settings")
public class EscalationSettings {

    @Id
    private Long id = 1L;

    @Column(name = "high_threshold_percent", nullable = false)
    private int highThresholdPercent = 70;

    @Column(name = "urgent_threshold_percent", nullable = false)
    private int urgentThresholdPercent = 90;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    public EscalationSettings() {
    }

    @PrePersist
    @PreUpdate
    protected void onTouch() {
        this.updatedAt = LocalDateTime.now();
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public int getHighThresholdPercent() { return highThresholdPercent; }
    public void setHighThresholdPercent(int highThresholdPercent) { this.highThresholdPercent = highThresholdPercent; }

    public int getUrgentThresholdPercent() { return urgentThresholdPercent; }
    public void setUrgentThresholdPercent(int urgentThresholdPercent) { this.urgentThresholdPercent = urgentThresholdPercent; }

    public LocalDateTime getUpdatedAt() { return updatedAt; }
}