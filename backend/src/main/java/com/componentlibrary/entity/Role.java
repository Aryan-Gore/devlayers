package com.componentlibrary.entity;

/** Account roles. Stored on the user row and checked on the server for every protected request. */
public enum Role {
    USER, MODERATOR, ADMIN;

    public boolean canModerate() {
        return this == MODERATOR || this == ADMIN;
    }
}
