package com.project.taskflowback.repository;

import com.project.taskflowback.model.Client;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface ClientRepository extends JpaRepository<Client, Long> {

    // Check whether a client with the same name already exists.
    boolean existsByClientNameIgnoreCase(String clientName);

    // Check duplicate client names while excluding the current client.
    boolean existsByClientNameIgnoreCaseAndIdNot(
            String clientName,
            Long id
    );
}
