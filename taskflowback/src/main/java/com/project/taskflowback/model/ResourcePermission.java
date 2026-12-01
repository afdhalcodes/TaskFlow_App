package com.project.taskflowback.model;

public enum ResourcePermission {

    VIEW(1),
    DOWNLOAD(2),
    EDIT(3);

    private final int level;

    ResourcePermission(int level) {
        this.level = level;
    }

    public boolean satisfies(ResourcePermission required) {
        return this.level >= required.level;
    }
}