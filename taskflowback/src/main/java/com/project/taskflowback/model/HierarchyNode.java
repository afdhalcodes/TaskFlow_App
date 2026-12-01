package com.project.taskflowback.model;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.LocalDateTime;

@Entity
@Table(
        name = "hierarchy_nodes",
        indexes = {
                @Index(name = "idx_hn_parent", columnList = "parent_node_id"),
                @Index(name = "idx_hn_client_type", columnList = "client_node_id, node_type")
        }
)
public class HierarchyNode {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    @Column(name = "node_type", nullable = false, updatable = false, length = 30)
    private NodeType nodeType;

    // NULL only for CLIENT nodes.
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "parent_node_id")
    private HierarchyNode parent;

    // The root CLIENT node this node belongs to. NULL for CLIENT nodes themselves.
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "client_node_id")
    private HierarchyNode clientNode;

    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;

    public HierarchyNode() {
    }

    @PrePersist
    protected void onCreate() {
        LocalDateTime now = LocalDateTime.now();
        this.createdAt = now;
        this.updatedAt = now;
    }

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = LocalDateTime.now();
    }

    /** Id of the client this node belongs to (its own id if it is a CLIENT node). */
    public Long getClientId() {
        return nodeType == NodeType.CLIENT ? id : clientNode.getId();
    }

    public Long getId() {
        return id;
    }

    public NodeType getNodeType() {
        return nodeType;
    }

    public void setNodeType(NodeType nodeType) {
        this.nodeType = nodeType;
    }

    public HierarchyNode getParent() {
        return parent;
    }

    public void setParent(HierarchyNode parent) {
        this.parent = parent;
    }

    public HierarchyNode getClientNode() {
        return clientNode;
    }

    public void setClientNode(HierarchyNode clientNode) {
        this.clientNode = clientNode;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }
}
