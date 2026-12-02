package com.project.taskflowback.repository;

import com.project.taskflowback.model.ProfileChangeRequest;
import com.project.taskflowback.model.ProfileChangeStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface ProfileChangeRequestRepository extends JpaRepository<ProfileChangeRequest, Long> {

    List<ProfileChangeRequest> findByEmployee_IdOrderByCreatedAtDesc(Long employeeId);

    List<ProfileChangeRequest> findByStatusOrderByCreatedAtDesc(ProfileChangeStatus status);
}