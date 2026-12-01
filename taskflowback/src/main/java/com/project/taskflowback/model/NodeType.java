package com.project.taskflowback.model;

/**
 * Levels of the hierarchy. A node may only sit under a node of a LOWER rank,
 * so levels can be skipped but never reversed, and cycles are impossible.
 */
public enum NodeType {

    CLIENT(0),
    CAMPAIGN(1),
    PROJECT(2),
    DELIVERABLE(3),
    TASK(4);

    private final int rank;

    NodeType(int rank) {
        this.rank = rank;
    }

    public boolean canBeChildOf(NodeType parentType) {
        return parentType.rank < this.rank;
    }
}
