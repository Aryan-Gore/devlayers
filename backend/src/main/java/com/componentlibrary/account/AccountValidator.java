package com.componentlibrary.account;

import com.componentlibrary.dto.request.AccountRequests;
import com.componentlibrary.dto.request.AuthRequests;
import com.componentlibrary.exception.ValidationFailedException;
import com.componentlibrary.security.PasswordPolicy;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Server-side validation of everything a person types about their account. Each method collects EVERY problem
 * and reports them together as "field: message" lines, so the form can show all of them at once. The browser runs
 * similar checks for convenience; nothing here relies on that.
 */
@Component
public class AccountValidator {

    public static final Pattern USERNAME = Pattern.compile("^[a-z0-9][a-z0-9_-]{2,29}$");
    public static final int MAX_EMAIL = 254;
    public static final int MAX_BIO = 500;

    /** Local part of up to 64 characters, then dot-separated host labels that start and end with a letter or digit. */
    private static final Pattern EMAIL = Pattern.compile(
            "^[A-Za-z0-9._%+'-]{1,64}@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\\.)+[A-Za-z]{2,24}$");

    /** `me` and the route names would collide with URLs such as /users/me; the rest would be misleading. */
    private static final Set<String> RESERVED_USERNAMES = Set.of(
            "me", "admin", "administrator", "root", "system", "support", "help", "moderator", "moderation", "mod",
            "devlayers", "componenthub", "api", "null", "undefined", "anonymous", "user", "users", "staff",
            "official", "security", "abuse", "postmaster", "webmaster", "info", "contact", "noreply", "no-reply",
            "login", "logout", "register", "signup", "signin", "settings", "dashboard", "profile", "account");

    private final PasswordPolicy passwords;

    public AccountValidator(PasswordPolicy passwords) {
        this.passwords = passwords;
    }

    /** A registration that passed every check, already normalized. */
    public record NewAccount(String fullName, String username, String email, String password) {
    }

    public NewAccount validateRegistration(AuthRequests.Register request) {
        if (request == null) {
            throw new ValidationFailedException(List.of("a request body is required"));
        }
        List<String> problems = new ArrayList<>();

        String fullName = collapse(request.fullName());
        checkFullName(fullName, problems);

        String username = normalizeUsername(request.username());
        if (username.isEmpty()) {
            problems.add("username: is required");
        } else if (!USERNAME.matcher(username).matches()) {
            problems.add("username: use 3 to 30 letters, digits, hyphens or underscores, starting with a letter or digit");
        } else if (RESERVED_USERNAMES.contains(username)) {
            problems.add("username: this username is reserved, please choose another");
        }

        String email = normalizeEmail(request.email());
        checkEmail(email, problems);

        String password = request.password() == null ? "" : request.password();
        for (String problem : passwords.problems(password, username, email)) {
            problems.add("password: " + problem);
        }
        if (!password.equals(request.confirmPassword())) {
            problems.add("confirmPassword: does not match the password");
        }
        if (!Boolean.TRUE.equals(request.acceptTerms())) {
            problems.add("acceptTerms: you must accept the terms to create an account");
        }
        if (!problems.isEmpty()) {
            throw new ValidationFailedException(problems);
        }
        return new NewAccount(fullName, username, email, password);
    }

    /** Profile fields after validation. Blank optional fields are null. */
    public record CleanProfile(String fullName, String bio, String avatarUrl, String websiteUrl, String githubUrl,
                               String linkedinUrl) {
    }

    public CleanProfile validateProfile(AccountRequests.ProfileUpdate request) {
        if (request == null) {
            throw new ValidationFailedException(List.of("a request body is required"));
        }
        List<String> problems = new ArrayList<>();

        String fullName = collapse(request.fullName());
        checkFullName(fullName, problems);

        String bio = request.bio() == null || request.bio().isBlank() ? null : request.bio().trim();
        if (bio != null) {
            if (bio.length() > MAX_BIO) {
                problems.add("bio: at most " + MAX_BIO + " characters");
            }
            if (bio.chars().anyMatch(c -> Character.isISOControl(c) && c != '\n' && c != '\r' && c != '\t')) {
                problems.add("bio: contains control characters");
            }
        }

        String avatar = url("avatarUrl", request.avatarUrl(), 300, Set.of(), problems);
        String website = url("websiteUrl", request.websiteUrl(), 200, Set.of(), problems);
        String github = url("githubUrl", request.githubUrl(), 200, Set.of("github.com"), problems);
        String linkedin = url("linkedinUrl", request.linkedinUrl(), 200, Set.of("linkedin.com"), problems);

        if (!problems.isEmpty()) {
            throw new ValidationFailedException(problems);
        }
        return new CleanProfile(fullName, bio, avatar, website, github, linkedin);
    }

    public static String normalizeEmail(String raw) {
        return raw == null ? "" : raw.trim().toLowerCase(Locale.ROOT);
    }

    public static String normalizeUsername(String raw) {
        return raw == null ? "" : raw.trim().toLowerCase(Locale.ROOT);
    }

    /** True for an address the registration form would accept (used to skip pointless lookups). */
    public static boolean looksLikeEmail(String normalized) {
        return normalized != null && normalized.length() <= MAX_EMAIL && EMAIL.matcher(normalized).matches();
    }

    private static void checkEmail(String email, List<String> problems) {
        if (email.isEmpty()) {
            problems.add("email: is required");
        } else if (email.length() > MAX_EMAIL) {
            problems.add("email: at most " + MAX_EMAIL + " characters");
        } else {
            String local = email.contains("@") ? email.substring(0, email.indexOf('@')) : email;
            if (!EMAIL.matcher(email).matches() || local.startsWith(".") || local.endsWith(".") || local.contains("..")) {
                problems.add("email: enter a valid email address");
            }
        }
    }

    private static void checkFullName(String fullName, List<String> problems) {
        if (fullName.isEmpty()) {
            problems.add("fullName: is required");
        } else if (fullName.length() < 2 || fullName.length() > 80) {
            problems.add("fullName: must be 2 to 80 characters");
        } else if (fullName.chars().anyMatch(Character::isISOControl)) {
            problems.add("fullName: contains control characters");
        } else if (fullName.chars().noneMatch(Character::isLetter)) {
            problems.add("fullName: must contain at least one letter");
        }
    }

    /** Trims and collapses runs of whitespace, so "  Ada   Lovelace " becomes "Ada Lovelace". */
    private static String collapse(String raw) {
        return raw == null ? "" : raw.trim().replaceAll("\\s+", " ");
    }

    private static String url(String field, String raw, int maxLength, Set<String> domains, List<String> problems) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String value = raw.trim();
        if (value.length() > maxLength) {
            problems.add(field + ": at most " + maxLength + " characters");
            return null;
        }
        if (value.chars().anyMatch(c -> Character.isISOControl(c) || Character.isWhitespace(c))) {
            problems.add(field + ": must not contain spaces or control characters");
            return null;
        }
        URI uri;
        try {
            uri = new URI(value);
        } catch (URISyntaxException ex) {
            problems.add(field + ": is not a valid web address");
            return null;
        }
        String host = uri.getHost();
        if (!"https".equalsIgnoreCase(uri.getScheme()) || host == null) {
            problems.add(field + ": must be a full address starting with https://");
            return null;
        }
        if (uri.getUserInfo() != null) {
            problems.add(field + ": must not contain a username or password");
            return null;
        }
        String lowerHost = host.toLowerCase(Locale.ROOT);
        if (lowerHost.equals("localhost") || lowerHost.matches("[0-9.]+") || lowerHost.contains(":")) {
            problems.add(field + ": must use a public host name");
            return null;
        }
        if (!domains.isEmpty() && domains.stream().noneMatch(d -> lowerHost.equals(d) || lowerHost.endsWith("." + d))) {
            problems.add(field + ": must be a " + String.join(" or ", domains) + " address");
            return null;
        }
        return value;
    }
}
