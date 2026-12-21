package com.componentlibrary.entity;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Minimal MAJOR.MINOR.PATCH value (no pre-release or build parts). */
public record SemVer(int major, int minor, int patch) implements Comparable<SemVer> {

    public static final SemVer INITIAL = new SemVer(1, 0, 0);
    private static final Pattern PATTERN = Pattern.compile("^(0|[1-9]\\d{0,5})\\.(0|[1-9]\\d{0,5})\\.(0|[1-9]\\d{0,5})$");

    public static SemVer parse(String text) {
        Matcher matcher = text == null ? null : PATTERN.matcher(text);
        if (matcher == null || !matcher.matches()) {
            throw new IllegalArgumentException("Not a MAJOR.MINOR.PATCH version: " + text);
        }
        return new SemVer(Integer.parseInt(matcher.group(1)), Integer.parseInt(matcher.group(2)), Integer.parseInt(matcher.group(3)));
    }

    public static boolean isValid(String text) {
        return text != null && PATTERN.matcher(text).matches();
    }

    /** @param bump "major", "minor" or "patch" */
    public SemVer bump(String bump) {
        return switch (bump) {
            case "major" -> new SemVer(major + 1, 0, 0);
            case "minor" -> new SemVer(major, minor + 1, 0);
            case "patch" -> new SemVer(major, minor, patch + 1);
            default -> throw new IllegalArgumentException("Unknown bump: " + bump);
        };
    }

    @Override
    public int compareTo(SemVer other) {
        if (major != other.major) return Integer.compare(major, other.major);
        if (minor != other.minor) return Integer.compare(minor, other.minor);
        return Integer.compare(patch, other.patch);
    }

    @Override
    public String toString() {
        return major + "." + minor + "." + patch;
    }
}
