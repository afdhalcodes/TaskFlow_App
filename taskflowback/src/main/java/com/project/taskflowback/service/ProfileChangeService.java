package com.project.taskflowback.service;

import com.project.taskflowback.dto.profile.*;
import com.project.taskflowback.exception.ResourceAlreadyExistsException;
import com.project.taskflowback.exception.ResourceNotFoundException;
import com.project.taskflowback.model.*;
import com.project.taskflowback.model.security.User;
import com.project.taskflowback.repository.EmployeeProfileRepository;
import com.project.taskflowback.repository.ProfileChangeRequestRepository;
import com.project.taskflowback.repository.UserRepository;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;

@Service
public class ProfileChangeService {

    private final ProfileChangeRequestRepository requestRepository;
    private final EmployeeProfileRepository employeeProfileRepository;
    private final UserRepository userRepository;
    private final HierarchyAccessService accessService;
    private final NotificationService notificationService;

    public ProfileChangeService(
            ProfileChangeRequestRepository requestRepository,
            EmployeeProfileRepository employeeProfileRepository,
            UserRepository userRepository,
            HierarchyAccessService accessService,
            NotificationService notificationService
    ) {
        this.requestRepository = requestRepository;
        this.employeeProfileRepository = employeeProfileRepository;
        this.userRepository = userRepository;
        this.accessService = accessService;
        this.notificationService = notificationService;
    }

    @Transactional
    public ProfileChangeResponse submitProfileChange(
            ProfileChangeSubmitRequest request,
            Authentication authentication
    ) {
        EmployeeProfile profile = accessService.getCurrentProfile(authentication);
        User user = profile.getUser();

        String nextFullName = request.fullName().trim();
        String nextEmail = request.email().trim().toLowerCase(Locale.ROOT);
        String nextPhone = accessService.trimOrNull(request.phone());
        String nextDesignation = accessService.trimOrNull(request.designation());
        String reason = accessService.trimOrNull(request.reason());

        if (userRepository.existsByEmailIgnoreCaseAndIdNot(nextEmail, user.getId())) {
            throw new ResourceAlreadyExistsException("Email already exists: " + nextEmail);
        }

        ProfileChangeRequest entity = new ProfileChangeRequest();
        entity.setEmployee(profile);
        entity.setRequestedBy(user);
        entity.setFullName(nextFullName);
        entity.setEmail(nextEmail);
        entity.setPhone(nextPhone);
        entity.setDesignation(nextDesignation);
        entity.setReason(reason);

        // Admin self-updates apply immediately without needing approval
        if (accessService.isAdmin(authentication)) {
            user.setEmail(nextEmail);
            userRepository.save(user);
            profile.setFullName(nextFullName);
            profile.setPhone(nextPhone);
            if (nextDesignation != null) {
                profile.setDesignation(nextDesignation);
            }
            employeeProfileRepository.save(profile);

            entity.setStatus(ProfileChangeStatus.APPROVED);
            entity.setReviewedBy(user);
            entity.setReviewComment("Applied directly by Admin");
            entity.setReviewedAt(LocalDateTime.now());
            return mapToResponse(requestRepository.save(entity));
        }

        entity.setStatus(ProfileChangeStatus.PENDING);
        ProfileChangeRequest saved = requestRepository.save(entity);
        notificationService.notifyAdminsProfileChangeRequest(saved);
        return mapToResponse(saved);
    }

    @Transactional(readOnly = true)
    public List<ProfileChangeResponse> getMyRequests(Authentication authentication) {
        EmployeeProfile profile = accessService.getCurrentProfile(authentication);
        return requestRepository.findByEmployee_IdOrderByCreatedAtDesc(profile.getId())
                .stream()
                .map(this::mapToResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<ProfileChangeResponse> getPendingRequests() {
        return requestRepository.findByStatusOrderByCreatedAtDesc(ProfileChangeStatus.PENDING)
                .stream()
                .map(this::mapToResponse)
                .toList();
    }

    @Transactional
    public ProfileChangeResponse reviewRequest(
            Long requestId,
            ProfileChangeReviewRequest reviewRequest,
            Authentication authentication
    ) {
        ProfileChangeRequest entity = requestRepository.findById(requestId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Profile change request not found with ID: " + requestId
                ));

        if (entity.getStatus() != ProfileChangeStatus.PENDING) {
            throw new IllegalArgumentException("This profile change request has already been reviewed");
        }

        User reviewer = accessService.getAuthenticatedUser(authentication);
        String reviewerName = employeeProfileRepository.findByUser_Id(reviewer.getId())
                .map(EmployeeProfile::getFullName)
                .orElse(reviewer.getUsername());

        entity.setReviewedBy(reviewer);
        entity.setReviewComment(accessService.trimOrNull(reviewRequest.comment()));
        entity.setReviewedAt(LocalDateTime.now());

        if (reviewRequest.approved()) {
            EmployeeProfile profile = entity.getEmployee();
            User targetUser = profile.getUser();
            if (userRepository.existsByEmailIgnoreCaseAndIdNot(entity.getEmail(), targetUser.getId())) {
                throw new ResourceAlreadyExistsException(
                        "Cannot approve: email already in use (" + entity.getEmail() + ")"
                );
            }
            targetUser.setEmail(entity.getEmail());
            userRepository.save(targetUser);

            profile.setFullName(entity.getFullName());
            profile.setPhone(entity.getPhone());
            if (entity.getDesignation() != null) {
                profile.setDesignation(entity.getDesignation());
            }
            employeeProfileRepository.save(profile);

            entity.setStatus(ProfileChangeStatus.APPROVED);
        } else {
            entity.setStatus(ProfileChangeStatus.DECLINED);
        }

        ProfileChangeRequest saved = requestRepository.save(entity);
        notificationService.resolveActionNotifications(
                "PROFILE_CHANGE_REQUEST",
                saved.getId(),
                NotificationType.PROFILE_CHANGE_REQUEST
        );
        notificationService.notifyProfileChangeDecision(saved, reviewRequest.approved(), reviewerName);
        return mapToResponse(saved);
    }

    private ProfileChangeResponse mapToResponse(ProfileChangeRequest r) {
        EmployeeProfile emp = r.getEmployee();
        String reviewerName = r.getReviewedBy() == null ? null : r.getReviewedBy().getUsername();
        if (r.getReviewedBy() != null) {
            reviewerName = employeeProfileRepository.findByUser_Id(r.getReviewedBy().getId())
                    .map(EmployeeProfile::getFullName)
                    .orElse(r.getReviewedBy().getUsername());
        }

        return new ProfileChangeResponse(
                r.getId(),
                emp.getId(),
                emp.getEmployeeCode(),
                emp.getFullName(),
                emp.getUser().getEmail(),
                emp.getPhone(),
                emp.getDesignation(),
                r.getFullName(),
                r.getEmail(),
                r.getPhone(),
                r.getDesignation(),
                r.getReason(),
                r.getStatus(),
                reviewerName,
                r.getReviewComment(),
                r.getCreatedAt(),
                r.getReviewedAt()
        );
    }
}