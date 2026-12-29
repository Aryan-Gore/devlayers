package com.componentlibrary.security;

import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Password rules, checked on the server (the frontend shows the same hints but is never trusted).
 * Length matters more than composition, so the rules are: at least 10 characters, at most 72 bytes (BCrypt ignores
 * everything after byte 72, so a longer password would silently be weaker than it looks), at least one letter and
 * one digit, not built from the username or the email, not a well-known weak password, not one repeated symbol.
 */
@Component
public class PasswordPolicy {

    public static final int MIN_LENGTH = 10;
    public static final int MAX_BYTES = 72;

    private static final Set<String> COMMON = Set.of(
            "password", "passw0rd", "p@ssw0rd", "p@ssword", "qwerty", "qwertyuiop", "qwerty123", "letmein",
            "welcome", "iloveyou", "admin", "administrator", "changeme", "monkey", "dragon", "football", "baseball",
            "master", "sunshine", "princess", "trustno1", "login", "starwars", "whatever", "freedom", "shadow",
            "superman", "hello", "hello123", "abc123", "asdfghjkl", "zxcvbnm", "1q2w3e4r", "1qaz2wsx", "zaq12wsx",
            "devlayers", "componenthub", "123456789", "1234567890", "12345678910", "0123456789");

    /** Human-readable problems; an empty list means the password is acceptable. */
    public List<String> problems(String password, String username, String email) {
        List<String> problems = new ArrayList<>();
        if (password == null || password.isEmpty()) {
            problems.add("is required");
            return problems;
        }
        if (password.length() < MIN_LENGTH) {
            problems.add("must be at least " + MIN_LENGTH + " characters long");
        }
        if (password.getBytes(StandardCharsets.UTF_8).length > MAX_BYTES) {
            problems.add("must be at most " + MAX_BYTES + " bytes long (about " + MAX_BYTES + " characters)");
        }
        if (password.chars().noneMatch(Character::isLetter)) {
            problems.add("must contain at least one letter");
        }
        if (password.chars().noneMatch(Character::isDigit)) {
            problems.add("must contain at least one digit");
        }
        if (password.chars().anyMatch(c -> Character.isISOControl(c))) {
            problems.add("must not contain control characters");
        }
        if (password.chars().boxed().collect(Collectors.toSet()).size() < 4) {
            problems.add("is too repetitive");
        }

        String lower = password.toLowerCase(Locale.ROOT);
        String stripped = lower.replaceAll("[0-9!@#$%^&*._-]+$", "");
        if (COMMON.contains(lower) || COMMON.contains(stripped)) {
            problems.add("is too common; choose something less guessable");
        }
        if (username != null && username.length() >= 4 && lower.contains(username.toLowerCase(Locale.ROOT))) {
            problems.add("must not contain your username");
        }
        if (email != null) {
            String local = email.contains("@") ? email.substring(0, email.indexOf('@')) : email;
            if (local.length() >= 4 && lower.contains(local.toLowerCase(Locale.ROOT))) {
                problems.add("must not contain the first part of your email address");
            }
        }
        return problems;
    }
}
