package com.componentlibrary.importer;

import com.componentlibrary.exception.InvalidRequestException;

public enum ImportMode {
    /** Existing slugs/ids are skipped (reported), everything else is imported. Repeatable. */
    SKIP_DUPLICATES("skip-duplicates"),
    /** Any invalid or duplicate entry rejects the whole import; nothing is written. */
    STRICT("strict");

    private final String value;

    ImportMode(String value) {
        this.value = value;
    }

    public String value() {
        return value;
    }

    public static ImportMode fromValue(String raw) {
        if (raw == null || raw.isBlank()) {
            return SKIP_DUPLICATES;
        }
        for (ImportMode mode : values()) {
            if (mode.value.equalsIgnoreCase(raw.trim())) {
                return mode;
            }
        }
        throw new InvalidRequestException("Unknown import mode '" + raw + "'. Use skip-duplicates or strict.");
    }
}
