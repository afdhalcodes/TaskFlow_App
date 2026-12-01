package com.project.taskflowback.repository;

import com.project.taskflowback.model.HierarchyResource;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface HierarchyResourceRepository extends JpaRepository<HierarchyResource, Long> {

    @Query("""
            select r from HierarchyResource r
            join fetch r.node
            join fetch r.uploadedBy
            where r.node.id = :nodeId
            order by r.uploadedAt desc
            """)
    List<HierarchyResource> findAllByNodeId(@Param("nodeId") Long nodeId);
}