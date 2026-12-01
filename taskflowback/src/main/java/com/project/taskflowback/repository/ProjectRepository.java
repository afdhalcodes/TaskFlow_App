package com.project.taskflowback.repository;

import com.project.taskflowback.model.Project;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface ProjectRepository extends JpaRepository<Project, Long> {

    // Duplicate names are only checked among siblings (same parent).
    boolean existsByNode_Parent_IdAndNameIgnoreCase(Long parentId, String name);

    boolean existsByNode_Parent_IdAndNameIgnoreCaseAndIdNot(
            Long parentId,
            String name,
            Long id
    );

    // Admin: every project, optionally limited to one client.
    @Query("""
            select p from Project p
            where (:clientId is null or p.node.clientNode.id = :clientId)
            order by p.name
            """)
    List<Project> findAllForAdmin(@Param("clientId") Long clientId);

    // Manager / Team Lead: projects they manage, plus every project of clients they manage.
    @Query("""
            select p from Project p
            where (:clientId is null or p.node.clientNode.id = :clientId)
              and (p.manager.id = :profileId
                   or exists (select c.id from Client c
                              where c.id = p.node.clientNode.id
                                and c.manager.id = :profileId))
            order by p.name
            """)
    List<Project> findVisibleTo(
            @Param("profileId") Long profileId,
            @Param("clientId") Long clientId
    );
}
