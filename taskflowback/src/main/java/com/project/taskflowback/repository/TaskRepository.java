package com.project.taskflowback.repository;

import com.project.taskflowback.model.Task;
import com.project.taskflowback.model.TaskPriority;
import com.project.taskflowback.model.TaskStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Set;

@Repository
public interface TaskRepository extends JpaRepository<Task, Long> {

    @Query("""
            select t from Task t
            join fetch t.node n
            join fetch n.parent
            join fetch t.assignedTo
            join fetch t.createdBy
            where (:parentNodeId is null or n.parent.id = :parentNodeId)
              and (:clientId is null or n.clientNode.id = :clientId)
              and (:status is null or t.status = :status)
              and (:priority is null or t.priority = :priority)
            order by t.dueAt asc, t.createdAt desc
            """)
    List<Task> findAllFiltered(
            @Param("parentNodeId") Long parentNodeId,
            @Param("clientId") Long clientId,
            @Param("status") TaskStatus status,
            @Param("priority") TaskPriority priority
    );

    @Query("""
            select t from Task t
            join fetch t.node n
            join fetch n.parent
            join fetch t.assignedTo
            join fetch t.createdBy
            where t.assignedTo.id = :employeeId
              and (:status is null or t.status = :status)
              and (:priority is null or t.priority = :priority)
            order by t.dueAt asc, t.createdAt desc
            """)
    List<Task> findAssignedToEmployee(
            @Param("employeeId") Long employeeId,
            @Param("status") TaskStatus status,
            @Param("priority") TaskPriority priority
    );

    @Query("""
            select t from Task t
            join fetch t.node n
            join fetch n.parent
            join fetch t.assignedTo a
            join fetch a.user
            join fetch t.createdBy
            where t.status not in :terminalStatuses
            """)
    List<Task> findActiveTasksForScheduler(
            @Param("terminalStatuses") Set<TaskStatus> terminalStatuses
    );

    List<Task> findByAssignedTo_Id(Long employeeId);
}