package com.project.taskflowback.repository;

import com.project.taskflowback.model.HierarchyNode;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface HierarchyNodeRepository extends JpaRepository<HierarchyNode, Long> {

    List<HierarchyNode> findByParent_Id(Long parentId);
}
