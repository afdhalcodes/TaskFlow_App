package com.project.taskflowback.repository;

import com.project.taskflowback.model.Department;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface DepartmentRepository extends JpaRepository<Department,Long> {

    List<Department> findAllByDepartmentHead_Id(Long employeeId);

    // Gets the department info based on the department name
    Optional<Department> findByDepartmentNameIgnoreCase(String departmentName);

    // Check whether the department exists
    boolean existsByDepartmentNameIgnoreCase(String departmentName);

    // Returns all the active departments
    List<Department> findAllByActiveTrueOrderByDepartmentNameAsc();

    // checks whether another department already uses the requested name, excluding the department currently being updated
    boolean existsByDepartmentNameIgnoreCaseAndIdNot(
            String departmentName,
            Long id
    );
}
