package com.componentlibrary;

import com.componentlibrary.account.mail.DevMailService;
import com.componentlibrary.account.mail.MailMessage;
import com.componentlibrary.account.mail.MailService;
import com.componentlibrary.entity.AccountStatus;
import com.componentlibrary.entity.AuditLog;
import com.componentlibrary.entity.Category;
import com.componentlibrary.entity.EmailVerificationToken;
import com.componentlibrary.entity.PasswordResetToken;
import com.componentlibrary.entity.RefreshToken;
import com.componentlibrary.entity.Role;
import com.componentlibrary.entity.User;
import com.componentlibrary.entity.UserProfile;
import com.componentlibrary.repository.AuditLogRepository;
import com.componentlibrary.repository.CategoryRepository;
import com.componentlibrary.repository.EmailVerificationTokenRepository;
import com.componentlibrary.repository.PasswordResetTokenRepository;
import com.componentlibrary.repository.RefreshTokenRepository;
import com.componentlibrary.repository.UserProfileRepository;
import com.componentlibrary.repository.UserRepository;
import com.componentlibrary.security.JwtService;
import com.componentlibrary.security.OpaqueTokens;
import com.fasterxml.jackson.databind.JsonNode;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Base class for every test that needs accounts. Users are created straight in the database (fast, no HTTP) and
 * signed in either by minting an access token or, when the test is about sessions, through the real login endpoint.
 * The development mail outbox is read instead of a mail server.
 *
 * Helper names (getAs, postAs, ...) differ from MockMvcRequestBuilders' get/post on purpose: an inherited method
 * called `get` would hide the statically imported one in every subclass.
 */
public abstract class AccountTestSupport extends ApiTestSupport {

    protected static final String AUTH = API + "/auth";
    /** Satisfies the password policy and contains none of the test usernames. */
    protected static final String PASSWORD = "Correct-horse-42";
    protected static final String ORIGIN = "http://localhost:5173";
    protected static final String REFRESH_COOKIE = "dl_refresh";

    private static final Pattern REFRESH_VALUE = Pattern.compile("dl_refresh=([^;]*)");
    private static final Pattern MAIL_TOKEN = Pattern.compile("[?&]token=([A-Za-z0-9_-]+)");

    /** The result of a real sign-in: the in-memory access token, the cookie value and the JSON body. */
    protected record Session(String accessToken, String refreshToken, JsonNode body) {
    }

    /** The 12 categories created by V2__seed_categories.sql (slug -> name, description). Tests may change them. */
    private static final Map<String, String[]> SEEDED_CATEGORIES = Map.ofEntries(
            seeded("buttons", "Buttons", "Actions, toggles and button groups"),
            seeded("cards", "Cards", "Content, pricing and profile cards"),
            seeded("navigation", "Navigation", "Navbars, tabs and menus"),
            seeded("forms", "Forms", "Inputs, switches and validation"),
            seeded("loaders", "Loaders", "Spinners, skeletons and progress"),
            seeded("modals", "Modals", "Dialogs, drawers and overlays"),
            seeded("tooltips", "Tooltips", "Hints and popovers"),
            seeded("background-effects", "Background Effects", "Grids, spotlights and patterns"),
            seeded("animations", "Animations", "Micro-interactions and motion"),
            seeded("layouts", "Layouts", "Heroes, footers, grids and app shells"),
            seeded("dashboards", "Dashboards", "Stat cards, charts and metrics"),
            seeded("advanced-components", "Advanced Components", "Tables, accordions and command menus"));

    private static Map.Entry<String, String[]> seeded(String slug, String name, String description) {
        return Map.entry(slug, new String[]{name, description});
    }

    @Autowired protected UserRepository users;
    @Autowired protected CategoryRepository categories;
    @Autowired protected UserProfileRepository profiles;
    @Autowired protected RefreshTokenRepository refreshTokens;
    @Autowired protected EmailVerificationTokenRepository verificationTokens;
    @Autowired protected PasswordResetTokenRepository resetTokens;
    @Autowired protected AuditLogRepository auditLogs;
    @Autowired protected PasswordEncoder passwordEncoder;
    @Autowired protected MailService mailService;
    @Autowired protected JwtService jwtService;

    /** Runs after ApiTestSupport.resetCatalog(). The database cascades remove tokens, profiles and favorites. */
    @BeforeEach
    void resetAccounts() {
        auditLogs.deleteAllInBatch();
        users.deleteAllInBatch();
        mail().clear();
        resetCategories();
    }

    /**
     * Categories live in the database for the whole test run (Flyway seeds them), and administrator tests create,
     * rename and disable them. Put them back so no test depends on what an earlier one did. By now the submissions
     * and components of the previous test are gone, so the extra categories are unreferenced and can be deleted.
     */
    private void resetCategories() {
        boolean changed = false;
        for (Category category : categories.findAll()) {
            String[] seeded = SEEDED_CATEGORIES.get(category.getSlug());
            if (seeded == null) {
                categories.delete(category);
                changed = true;
            } else if (!category.isEnabled() || !seeded[0].equals(category.getName())
                    || !seeded[1].equals(category.getDescription())) {
                category.setEnabled(true);
                category.setName(seeded[0]);
                category.setDescription(seeded[1]);
                categories.save(category);
                changed = true;
            }
        }
        if (changed) {
            cacheManager.getCacheNames().forEach(name -> cacheManager.getCache(name).clear());
        }
    }

    // ------------------------------------------------------------------ users

    protected User createUser(String username, Role role, boolean emailVerified) {
        return createUser(username, role, emailVerified, AccountStatus.ACTIVE);
    }

    protected User createUser(String username, Role role, boolean emailVerified, AccountStatus accountStatus) {
        User user = new User();
        user.setUsername(username);
        user.setEmail(username + "@example.test");
        user.setFullName(Character.toUpperCase(username.charAt(0)) + username.substring(1) + " Tester");
        user.setPasswordHash(passwordEncoder.encode(PASSWORD));
        user.setRole(role);
        user.setAccountStatus(accountStatus);
        user.setEmailVerified(emailVerified);
        user.setTermsAcceptedAt(Instant.now());
        User saved = users.saveAndFlush(user);
        profiles.saveAndFlush(new UserProfile(saved));
        return saved;
    }

    /** A verified, active USER. */
    protected User member(String username) {
        return createUser(username, Role.USER, true);
    }

    protected User moderator(String username) {
        return createUser(username, Role.MODERATOR, true);
    }

    protected User administrator(String username) {
        return createUser(username, Role.ADMIN, true);
    }

    protected User reload(User user) {
        return users.findById(user.getId()).orElseThrow();
    }

    /** An access token for the user without going through the login endpoint. */
    protected String tokenFor(User user) {
        return jwtService.issue(user).value();
    }

    // ------------------------------------------------------------------ requests

    protected ResultActions getAs(String path, String accessToken) throws Exception {
        return sendAs(HttpMethod.GET, path, accessToken, null);
    }

    protected ResultActions postAs(String path, String accessToken, Object body) throws Exception {
        return sendAs(HttpMethod.POST, path, accessToken, body);
    }

    protected ResultActions putAs(String path, String accessToken, Object body) throws Exception {
        return sendAs(HttpMethod.PUT, path, accessToken, body);
    }

    protected ResultActions patchAs(String path, String accessToken, Object body) throws Exception {
        return sendAs(HttpMethod.PATCH, path, accessToken, body);
    }

    protected ResultActions deleteAs(String path, String accessToken) throws Exception {
        return sendAs(HttpMethod.DELETE, path, accessToken, null);
    }

    /** `accessToken` null means anonymous; `body` null means no body; a String body is sent as it is. */
    protected ResultActions sendAs(HttpMethod method, String path, String accessToken, Object body) throws Exception {
        MockHttpServletRequestBuilder request = MockMvcRequestBuilders.request(method, path);
        if (accessToken != null) {
            request.header(HttpHeaders.AUTHORIZATION, "Bearer " + accessToken);
        }
        if (body != null) {
            request.contentType(MediaType.APPLICATION_JSON)
                    .content(body instanceof String text ? text : json.writeValueAsString(body));
        }
        return mvc.perform(request);
    }

    /** The two things the browser app adds to the cookie endpoints (login, refresh, logout). */
    protected MockHttpServletRequestBuilder webClient(MockHttpServletRequestBuilder request) {
        return request.header("X-DevLayers-Client", "web").header("Origin", ORIGIN);
    }

    protected ResultActions loginAs(String identifier, String password) throws Exception {
        return mvc.perform(webClient(MockMvcRequestBuilders.post(AUTH + "/login"))
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("identifier", identifier, "password", password))));
    }

    /** Signs in through the real endpoint (password = PASSWORD) and fails the test if it is refused. */
    protected Session signIn(String identifier) throws Exception {
        return signIn(identifier, PASSWORD);
    }

    protected Session signIn(String identifier, String password) throws Exception {
        MvcResult result = loginAs(identifier, password).andExpect(status().isOk()).andReturn();
        return session(result);
    }

    protected Session session(MvcResult result) throws Exception {
        JsonNode body = json.readTree(result.getResponse().getContentAsString());
        return new Session(body.path("accessToken").asText(), refreshCookie(result), body);
    }

    protected ResultActions refreshWith(String refreshToken) throws Exception {
        return cookieEndpoint("/refresh", refreshToken);
    }

    protected ResultActions logoutWith(String refreshToken) throws Exception {
        return cookieEndpoint("/logout", refreshToken);
    }

    private ResultActions cookieEndpoint(String path, String refreshToken) throws Exception {
        MockHttpServletRequestBuilder request = webClient(MockMvcRequestBuilders.post(AUTH + path));
        if (refreshToken != null) {
            request.cookie(new Cookie(REFRESH_COOKIE, refreshToken));
        }
        return mvc.perform(request);
    }

    /** The value of the dl_refresh cookie a response set, or null. */
    protected String refreshCookie(MvcResult result) {
        String header = setCookieHeader(result);
        if (header == null) {
            return null;
        }
        Matcher matcher = REFRESH_VALUE.matcher(header);
        return matcher.find() ? matcher.group(1) : null;
    }

    /** The whole Set-Cookie header for dl_refresh (attributes included), or null. */
    protected String setCookieHeader(MvcResult result) {
        for (String header : result.getResponse().getHeaders(HttpHeaders.SET_COOKIE)) {
            if (header.startsWith(REFRESH_COOKIE + "=")) {
                return header;
            }
        }
        return null;
    }

    protected JsonNode read(MvcResult result) throws Exception {
        return json.readTree(result.getResponse().getContentAsString());
    }

    protected JsonNode read(ResultActions actions) throws Exception {
        return read(actions.andReturn());
    }

    // ------------------------------------------------------------------ mail

    protected DevMailService mail() {
        return (DevMailService) mailService;
    }

    protected List<MailMessage> mailTo(String address) {
        return mail().outbox().stream().filter(message -> message.to().equalsIgnoreCase(address)).toList();
    }

    protected MailMessage lastMailTo(String address) {
        List<MailMessage> all = mailTo(address);
        assertThat(all).as("mail sent to " + address).isNotEmpty();
        return all.get(all.size() - 1);
    }

    /** The one-time token in the link of a verification or reset mail. */
    protected static String tokenIn(MailMessage message) {
        Matcher matcher = MAIL_TOKEN.matcher(message.body());
        assertThat(matcher.find()).as("a token link in the mail body").isTrue();
        return matcher.group(1);
    }

    // ------------------------------------------------------------------ tokens stored directly

    /**
     * Stores a refresh session and returns the raw cookie value. `revokedAt` non-null means it was ended the way a
     * logout, suspension or password change ends it (revoked, not rotated).
     */
    protected String storeRefreshToken(User user, Instant expiresAt, Instant revokedAt) {
        String raw = OpaqueTokens.generate();
        RefreshToken token = new RefreshToken(user, OpaqueTokens.sha256(raw), expiresAt);
        if (revokedAt != null) {
            token.revoke(revokedAt);
        }
        refreshTokens.saveAndFlush(token);
        return raw;
    }

    /** A session that a refresh replaced at `rotatedAt`: if it ever comes back it is treated as stolen. */
    protected String storeRotatedRefreshToken(User user, Instant expiresAt, Instant rotatedAt) {
        String raw = OpaqueTokens.generate();
        RefreshToken token = new RefreshToken(user, OpaqueTokens.sha256(raw), expiresAt);
        token.rotate(rotatedAt);
        refreshTokens.saveAndFlush(token);
        return raw;
    }

    protected String storeVerificationToken(User user, Instant expiresAt) {
        String raw = OpaqueTokens.generate();
        verificationTokens.saveAndFlush(new EmailVerificationToken(user, OpaqueTokens.sha256(raw), expiresAt));
        return raw;
    }

    protected String storeResetToken(User user, Instant expiresAt) {
        String raw = OpaqueTokens.generate();
        resetTokens.saveAndFlush(new PasswordResetToken(user, OpaqueTokens.sha256(raw), expiresAt));
        return raw;
    }

    // ------------------------------------------------------------------ audit

    protected List<AuditLog> audits(String action) {
        return auditLogs.findAll().stream().filter(entry -> action.equals(entry.getAction())).toList();
    }
}
