package com.project.taskflowback.service;

import com.project.taskflowback.dto.resource.*;
import com.project.taskflowback.exception.ResourceNotFoundException;
import com.project.taskflowback.model.*;
import com.project.taskflowback.repository.HierarchyResourceRepository;
import com.project.taskflowback.repository.ResourceAccessRepository;
import com.project.taskflowback.repository.TaskRepository;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.Set;

@Service
public class HierarchyResourceService {

    private final HierarchyResourceRepository resourceRepository;
    private final ResourceAccessRepository accessRepository;
    private final TaskRepository taskRepository;
    private final HierarchyNodeService hierarchyNodeService;
    private final HierarchyAccessService accessService;

    public HierarchyResourceService(
            HierarchyResourceRepository resourceRepository,
            ResourceAccessRepository accessRepository,
            TaskRepository taskRepository,
            HierarchyNodeService hierarchyNodeService,
            HierarchyAccessService accessService
    ) {
        this.resourceRepository = resourceRepository;
        this.accessRepository = accessRepository;
        this.taskRepository = taskRepository;
        this.hierarchyNodeService = hierarchyNodeService;
        this.accessService = accessService;
    }

    @Transactional
    public HierarchyResourceResponse addResource(
            Long nodeId,
            HierarchyResourceRequest request,
            Authentication authentication
    ) {
        HierarchyNode node = hierarchyNodeService.getNode(nodeId);
        Client client = accessService.findClientById(node.getClientId());
        accessService.assertClientActive(client);
        assertCanManageResourceNode(node, authentication);

        LocalDateTime releaseAt = request.releaseAt();
        LocalDateTime expiryAt = request.expiryAt();
        if (node.getNodeType() == NodeType.TASK) {
            Task task = taskRepository.findById(node.getId()).orElse(null);
            if (task != null) {
                if (releaseAt == null) {
                    releaseAt = task.getStartAt();
                }
                if (expiryAt == null) {
                    expiryAt = task.getDueAt();
                }
            }
        }
        validateWindow(releaseAt, expiryAt);

        EmployeeProfile uploader = accessService.getCurrentProfile(authentication);

        HierarchyResource resource = new HierarchyResource();
        resource.setNode(node);
        resource.setResourceName(request.resourceName().trim());
        resource.setResourceUrl(request.resourceUrl().trim());
        resource.setResourceType(request.resourceType());
        resource.setResourceCategory(request.resourceCategory());
        resource.setDescription(accessService.trimOrNull(request.description()));
        resource.setReleaseAt(releaseAt);
        resource.setExpiryAt(expiryAt);
        resource.setUploadedBy(uploader);

        return mapToResponse(resourceRepository.save(resource), true, true, LocalDateTime.now());
    }

    @Transactional(readOnly = true)
    public List<HierarchyResourceResponse> getResourcesForNode(
            Long nodeId,
            Authentication authentication
    ) {
        HierarchyNode node = hierarchyNodeService.getNode(nodeId);
        LocalDateTime now = LocalDateTime.now();

        if (canManageResourceNode(node, authentication)) {
            return resourceRepository.findAllByNodeId(nodeId).stream()
                    .map(r -> mapToResponse(r, true, r.isWithinAccessWindow(now), now))
                    .toList();
        }

        EmployeeProfile currentEmployee = accessService.getCurrentProfile(authentication);
        boolean taskUnlocked = isTaskNodeUnlocked(node, now);

        return resourceRepository.findAllByNodeId(nodeId).stream()
                .filter(r -> resolveEmployeePermission(r, currentEmployee, now).isPresent())
                .map(r -> {
                    boolean accessible = taskUnlocked && r.isWithinAccessWindow(now);
                    return mapToResponse(r, accessible, accessible, now);
                })
                .toList();
    }

    @Transactional(readOnly = true)
    public ResourceAccessLinkResponse getResourceAccessLink(
            Long resourceId,
            ResourcePermission requiredPermission,
            Authentication authentication
    ) {
        HierarchyResource resource = findResourceById(resourceId);
        LocalDateTime now = LocalDateTime.now();

        if (canManageResourceNode(resource.getNode(), authentication)) {
            return new ResourceAccessLinkResponse(
                    resource.getId(),
                    resource.getResourceName(),
                    resource.getResourceUrl(),
                    resource.getResourceType(),
                    ResourcePermission.EDIT,
                    resource.getReleaseAt(),
                    resource.getExpiryAt()
            );
        }

        EmployeeProfile currentEmployee = accessService.getCurrentProfile(authentication);
        ResourcePermission granted = resolveEmployeePermission(resource, currentEmployee, now)
                .orElseThrow(() -> new AccessDeniedException(
                        "You do not have permission to access this resource"
                ));

        if (!granted.satisfies(requiredPermission)) {
            throw new AccessDeniedException(
                    "Your permission (" + granted + ") is insufficient for " + requiredPermission
            );
        }

        if (!isTaskNodeUnlocked(resource.getNode(), now)) {
            throw new AccessDeniedException(
                    "This resource is locked until the task unlock time"
            );
        }
        if (!resource.isReleased(now)) {
            throw new AccessDeniedException(
                    "This resource is not available until its scheduled release time"
            );
        }
        if (resource.isExpired(now)) {
            throw new AccessDeniedException(
                    "Access to this resource has expired"
            );
        }

        return new ResourceAccessLinkResponse(
                resource.getId(),
                resource.getResourceName(),
                resource.getResourceUrl(),
                resource.getResourceType(),
                granted,
                resource.getReleaseAt(),
                resource.getExpiryAt()
        );
    }

    @Transactional
    public HierarchyResourceResponse updateResource(
            Long resourceId,
            HierarchyResourceRequest request,
            Authentication authentication
    ) {
        HierarchyResource resource = findResourceById(resourceId);
        assertCanEditResource(resource, authentication);

        LocalDateTime releaseAt = request.releaseAt();
        LocalDateTime expiryAt = request.expiryAt();
        if (resource.getNode().getNodeType() == NodeType.TASK) {
            Task task = taskRepository.findById(resource.getNode().getId()).orElse(null);
            if (task != null) {
                if (releaseAt == null) {
                    releaseAt = task.getStartAt();
                }
                if (expiryAt == null) {
                    expiryAt = task.getDueAt();
                }
            }
        }
        validateWindow(releaseAt, expiryAt);

        resource.setResourceName(request.resourceName().trim());
        resource.setResourceUrl(request.resourceUrl().trim());
        resource.setResourceType(request.resourceType());
        resource.setResourceCategory(request.resourceCategory());
        resource.setDescription(accessService.trimOrNull(request.description()));
        resource.setReleaseAt(releaseAt);
        resource.setExpiryAt(expiryAt);

        LocalDateTime now = LocalDateTime.now();
        return mapToResponse(resourceRepository.save(resource), true, resource.isWithinAccessWindow(now), now);
    }

    @Transactional
    public void deleteResource(Long resourceId, Authentication authentication) {
        HierarchyResource resource = findResourceById(resourceId);
        assertCanManageResourceNode(resource.getNode(), authentication);
        resourceRepository.delete(resource);
    }

    @Transactional
    public ResourceAccessResponse grantOrUpdatePermission(
            Long resourceId,
            ResourceAccessGrantRequest request,
            Authentication authentication
    ) {
        HierarchyResource resource = findResourceById(resourceId);
        assertCanManageResourceNode(resource.getNode(), authentication);

        EmployeeProfile targetEmployee = accessService.resolveActiveEmployee(request.employeeId());
        EmployeeProfile granter = accessService.getCurrentProfile(authentication);

        ResourceAccess access = accessRepository
                .findByResource_IdAndEmployee_Id(resourceId, targetEmployee.getId())
                .orElseGet(ResourceAccess::new);

        access.setResource(resource);
        access.setEmployee(targetEmployee);
        access.setPermission(request.permission());
        access.setRevoked(Boolean.TRUE.equals(request.revoked()));
        access.setGrantedBy(granter);

        return mapAccessToResponse(accessRepository.save(access));
    }

    @Transactional(readOnly = true)
    public List<ResourceAccessResponse> getResourcePermissions(
            Long resourceId,
            Authentication authentication
    ) {
        HierarchyResource resource = findResourceById(resourceId);
        assertCanManageResourceNode(resource.getNode(), authentication);

        return accessRepository.findAllByResourceId(resourceId).stream()
                .map(this::mapAccessToResponse)
                .toList();
    }

    @Transactional
    public void removePermission(
            Long resourceId,
            Long employeeId,
            Authentication authentication
    ) {
        HierarchyResource resource = findResourceById(resourceId);
        assertCanManageResourceNode(resource.getNode(), authentication);

        ResourceAccess access = accessRepository
                .findByResource_IdAndEmployee_Id(resourceId, employeeId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Permission record not found for resource " + resourceId
                                + " and employee " + employeeId
                ));

        accessRepository.delete(access);
    }

    private boolean canManageResourceNode(HierarchyNode node, Authentication authentication) {
        if (accessService.canManageBranch(node, authentication)) {
            return true;
        }
        if (node.getNodeType() == NodeType.TASK && !accessService.isAdmin(authentication)) {
            Long currentUserId = accessService.getPrincipal(authentication).getId();
            Long profileId = accessService.getCurrentProfile(authentication).getId();
            return taskRepository.findById(node.getId())
                    .map(t -> t.getCreatedBy().getId().equals(currentUserId)
                            || accessService.isSubordinate(t.getAssignedTo(), profileId))
                    .orElse(false);
        }
        return false;
    }

    private void assertCanManageResourceNode(HierarchyNode node, Authentication authentication) {
        if (!canManageResourceNode(node, authentication)) {
            throw new AccessDeniedException(
                    "You do not have permission to manage resources for this node"
            );
        }
    }

    private void assertCanEditResource(HierarchyResource resource, Authentication authentication) {
        if (canManageResourceNode(resource.getNode(), authentication)) {
            return;
        }
        EmployeeProfile currentEmployee = accessService.getCurrentProfile(authentication);
        if (resource.getUploadedBy().getId().equals(currentEmployee.getId())) {
            return;
        }
        ResourcePermission granted = resolveEmployeePermission(resource, currentEmployee, LocalDateTime.now())
                .orElseThrow(() -> new AccessDeniedException(
                        "You do not have permission to edit this resource"
                ));
        if (!granted.satisfies(ResourcePermission.EDIT)) {
            throw new AccessDeniedException("EDIT permission is required to modify this resource");
        }
    }

    private boolean isTaskNodeUnlocked(HierarchyNode node, LocalDateTime now) {
        if (node.getNodeType() != NodeType.TASK) {
            return true;
        }
        return taskRepository.findById(node.getId())
                .map(t -> t.getStartAt() == null || !now.isBefore(t.getStartAt()))
                .orElse(true);
    }

    /**
     * Explicit ResourceAccess (including revoked=true) takes precedence;
     * otherwise employees assigned to an unlocked, non-cancelled Task under this node inherit DOWNLOAD access.
     */
    private Optional<ResourcePermission> resolveEmployeePermission(
            HierarchyResource resource,
            EmployeeProfile employee,
            LocalDateTime now
    ) {
        Optional<ResourceAccess> explicit = accessRepository
                .findByResource_IdAndEmployee_Id(resource.getId(), employee.getId());

        if (explicit.isPresent()) {
            ResourceAccess ra = explicit.get();
            if (ra.isRevoked()) {
                return Optional.empty();
            }
            return Optional.of(ra.getPermission());
        }

        Long resourceNodeId = resource.getNode().getId();
        boolean inheritedFromUnlockedTask = taskRepository.findByAssignedTo_Id(employee.getId()).stream()
                .filter(task -> task.getStatus() != TaskStatus.CANCELLED)
                .filter(task -> task.getStartAt() == null || !now.isBefore(task.getStartAt()))
                .anyMatch(task -> {
                    Set<Long> ancestors = accessService.collectAncestorIdsIncludingSelf(task.getNode());
                    return ancestors.contains(resourceNodeId);
                });

        if (inheritedFromUnlockedTask) {
            return Optional.of(ResourcePermission.DOWNLOAD);
        }
        return Optional.empty();
    }

    private void validateWindow(LocalDateTime releaseAt, LocalDateTime expiryAt) {
        if (releaseAt != null && expiryAt != null && !expiryAt.isAfter(releaseAt)) {
            throw new IllegalArgumentException("Expiry time must be after release time");
        }
    }

    private HierarchyResource findResourceById(Long resourceId) {
        return resourceRepository.findById(resourceId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Resource not found with ID: " + resourceId
                ));
    }

    private HierarchyResourceResponse mapToResponse(
            HierarchyResource r,
            boolean includeUrl,
            boolean accessibleNow,
            LocalDateTime now
    ) {
        return new HierarchyResourceResponse(
                r.getId(),
                r.getNode().getId(),
                r.getNode().getNodeType(),
                r.getResourceName(),
                includeUrl ? r.getResourceUrl() : null,
                r.getResourceType(),
                r.getResourceCategory(),
                r.getDescription(),
                r.getReleaseAt(),
                r.getExpiryAt(),
                accessibleNow,
                r.getUploadedBy().getId(),
                r.getUploadedBy().getFullName(),
                r.getUploadedAt()
        );
    }

    private ResourceAccessResponse mapAccessToResponse(ResourceAccess ra) {
        return new ResourceAccessResponse(
                ra.getId(),
                ra.getResource().getId(),
                ra.getEmployee().getId(),
                ra.getEmployee().getFullName(),
                ra.getPermission(),
                ra.isRevoked(),
                ra.getGrantedBy().getId(),
                ra.getGrantedBy().getFullName(),
                ra.getGrantedAt()
        );
    }
}