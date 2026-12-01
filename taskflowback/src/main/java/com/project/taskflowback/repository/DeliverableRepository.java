package com.project.taskflowback.repository;

import com.project.taskflowback.model.Deliverable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface DeliverableRepository extends JpaRepository<Deliverable, Long> {

    boolean existsByNode_Parent_IdAndNameIgnoreCase(Long parentId, String name);

    boolean existsByNode_Parent_IdAndNameIgnoreCaseAndIdNot(
            Long parentId,
            String name,
            Long id
    );

    @Query("""
            select d from Deliverable d
            join fetch d.node n
            join fetch n.parent
            join fetch d.manager
            join fetch d.createdBy
            where (:parentNodeId is null or n.parent.id = :parentNodeId)
              and (:clientId is null or n.clientNode.id = :clientId)
            order by d.dueDate asc, d.name asc
            """)
    List<Deliverable> findAllForAdmin(
            @Param("parentNodeId") Long parentNodeId,
            @Param("clientId") Long clientId
    );

    @Query("""
            select d from Deliverable d
            join fetch d.node n
            join fetch n.parent p
            left join p.parent gp
            join fetch d.manager
            join fetch d.createdBy
            where (:parentNodeId is null or p.id = :parentNodeId)
              and (:clientId is null or n.clientNode.id = :clientId)
              and (
                   d.manager.id = :profileId
                   or exists (select cl.id from Client cl
                              where cl.id = n.clientNode.id
                                and cl.manager.id = :profileId)
                   or exists (select c.id from Campaign c
                              where (c.id = p.id or (gp.id is not null and c.id = gp.id))
                                and c.manager.id = :profileId)
                   or exists (select pr.id from Project pr
                              where pr.id = p.id
                                and pr.manager.id = :profileId)
              )
            order by d.dueDate asc, d.name asc
            """)
    List<Deliverable> findVisibleTo(
            @Param("profileId") Long profileId,
            @Param("parentNodeId") Long parentNodeId,
            @Param("clientId") Long clientId
    );
}