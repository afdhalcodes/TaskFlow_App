package com.project.taskflowback.repository;

import com.project.taskflowback.model.TaskSubmission;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface TaskSubmissionRepository extends JpaRepository<TaskSubmission, Long> {

    @Query("""
            select distinct ts from TaskSubmission ts
            join fetch ts.task
            join fetch ts.submittedBy
            left join fetch ts.reviewedBy
            left join fetch ts.resources
            where ts.task.id = :taskId
            order by ts.submissionNumber desc
            """)
    List<TaskSubmission> findAllByTaskIdWithDetails(@Param("taskId") Long taskId);

    @Query("""
            select ts from TaskSubmission ts
            join fetch ts.task
            join fetch ts.submittedBy
            left join fetch ts.reviewedBy
            left join fetch ts.resources
            where ts.id = :id and ts.task.id = :taskId
            """)
    Optional<TaskSubmission> findByIdAndTaskIdWithDetails(
            @Param("id") Long id,
            @Param("taskId") Long taskId
    );

    @Query("""
            select coalesce(max(ts.submissionNumber), 0)
            from TaskSubmission ts
            where ts.task.id = :taskId
            """)
    Integer findMaxSubmissionNumberByTaskId(@Param("taskId") Long taskId);
}