package com.componentlibrary.submission;

import java.util.regex.Pattern;

/** Public submission ids are random UUIDs (never sequence numbers); anything else is "not found" before any query. */
public final class SubmissionIds {

    private static final Pattern UUID_FORMAT =
            Pattern.compile("^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$");

    private SubmissionIds() {
    }

    public static boolean isValid(String id) {
        return id != null && UUID_FORMAT.matcher(id).matches();
    }
}
