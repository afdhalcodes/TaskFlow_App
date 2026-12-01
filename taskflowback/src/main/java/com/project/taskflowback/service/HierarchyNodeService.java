package com.project.taskflowback.service;

import com.project.taskflowback.exception.ResourceNotFoundException;
import com.project.taskflowback.model.HierarchyNode;
import com.project.taskflowback.model.NodeType;
import com.project.taskflowback.repository.HierarchyNodeRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * The only place hierarchy nodes are created, so the parent/child rules
 * are enforced in one spot for every entity type.
 */
@Service
public class HierarchyNodeService {

    private final HierarchyNodeRepository nodeRepository;

    public HierarchyNodeService(HierarchyNodeRepository nodeRepository) {
        this.nodeRepository = nodeRepository;
    }

    // Creates the root node for a new client.
    @Transactional
    public HierarchyNode createClientNode() {

        HierarchyNode node = new HierarchyNode();
        node.setNodeType(NodeType.CLIENT);

        return nodeRepository.save(node);
    }

    // Creates a node of the given type under an existing parent.
    @Transactional
    public HierarchyNode createChildNode(NodeType type, Long parentNodeId) {

        if (type == NodeType.CLIENT) {
            throw new IllegalArgumentException(
                    "A client is always a root and cannot have a parent"
            );
        }

        HierarchyNode parent = getNode(parentNodeId);

        if (!type.canBeChildOf(parent.getNodeType())) {
            throw new IllegalArgumentException(
                    "A " + type + " cannot be created under a "
                            + parent.getNodeType()
            );
        }

        HierarchyNode node = new HierarchyNode();
        node.setNodeType(type);
        node.setParent(parent);
        node.setClientNode(
                parent.getNodeType() == NodeType.CLIENT
                        ? parent
                        : parent.getClientNode()
        );

        return nodeRepository.save(node);
    }

    @Transactional(readOnly = true)
    public HierarchyNode getNode(Long nodeId) {

        return nodeRepository.findById(nodeId)
                .orElseThrow(() ->
                        new ResourceNotFoundException(
                                "Hierarchy node not found with ID: " + nodeId
                        )
                );
    }
}
