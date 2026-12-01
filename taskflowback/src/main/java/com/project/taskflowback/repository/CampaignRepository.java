package com.project.taskflowback.repository;

import com.project.taskflowback.model.Campaign;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface CampaignRepository extends JpaRepository<Campaign, Long> {

    boolean existsByNode_Parent_IdAndNameIgnoreCase(Long parentId, String name);

    boolean existsByNode_Parent_IdAndNameIgnoreCaseAndIdNot(
            Long parentId,
            String name,
            Long id
    );

    @Query("""
            select c from Campaign c
            join fetch c.node
            join fetch c.manager
            join fetch c.createdBy
            where (:clientId is null or c.node.clientNode.id = :clientId)
            order by c.name
            """)
    List<Campaign> findAllForAdmin(@Param("clientId") Long clientId);

    @Query("""
            select c from Campaign c
            join fetch c.node
            join fetch c.manager
            join fetch c.createdBy
            where (:clientId is null or c.node.clientNode.id = :clientId)
              and (c.manager.id = :profileId
                   or exists (select cl.id from Client cl
                              where cl.id = c.node.clientNode.id
                                and cl.manager.id = :profileId))
            order by c.name
            """)
    List<Campaign> findVisibleTo(
            @Param("profileId") Long profileId,
            @Param("clientId") Long clientId
    );
}