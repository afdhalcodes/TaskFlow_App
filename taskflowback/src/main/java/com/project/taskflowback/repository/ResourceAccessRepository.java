package com.project.taskflowback.repository;

import com.project.taskflowback.model.ResourceAccess;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface ResourceAccessRepository extends JpaRepository<ResourceAccess, Long> {

    Optional<ResourceAccess> findByResource_IdAndEmployee_Id(Long resourceId, Long employeeId);

    @Query("""
            select ra from ResourceAccess ra
            join fetch ra.employee
            join fetch ra.grantedBy
            where ra.resource.id = :resourceId
            order by ra.grantedAt desc
            """)
    List<ResourceAccess> findAllByResourceId(@Param("resourceId") Long resourceId);
}