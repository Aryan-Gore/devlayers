package com.componentlibrary.account;

import com.componentlibrary.account.mail.AccountMailer;
import com.componentlibrary.dto.request.AuthRequests;
import com.componentlibrary.dto.response.AuthResponses;
import com.componentlibrary.entity.AccountStatus;
import com.componentlibrary.entity.EmailVerificationToken;
import com.componentlibrary.entity.PasswordResetToken;
import com.componentlibrary.entity.RefreshToken;
import com.componentlibrary.entity.Role;
import com.componentlibrary.entity.User;
import com.componentlibrary.entity.UserProfile;
import com.componentlibrary.exception.DuplicateResourceException;
import com.componentlibrary.exception.ForbiddenException;
import com.componentlibrary.exception.InvalidRequestException;
import com.componentlibrary.exception.ResourceNotFoundException;
import com.componentlibrary.exception.StaleRefreshTokenException;
import com.componentlibrary.exception.TooManyRequestsException;
import com.componentlibrary.exception.UnauthorizedException;
import com.componentlibrary.exception.ValidationFailedException;
import com.componentlibrary.repository.EmailVerificationTokenRepository;
import com.componentlibrary.repository.PasswordResetTokenRepository;
import com.componentlibrary.repository.RefreshTokenRepository;
import com.componentlibrary.repository.UserProfileRepository;
import com.componentlibrary.repository.UserRepository;
import com.componentlibrary.security.AuthSettings;
import com.componentlibrary.security.AuthUser;
import com.componentlibrary.security.JwtService;
import com.componentlibrary.security.OpaqueTokens;
import com.componentlibrary.security.PasswordPolicy;
import com.componentlibrary.security.RateLimiter;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

/**
 * Registration, sign-in, token refresh, sign-out, email verification and the password flows.
 *
 * Security decisions that are easy to miss:
 *  - passwords are hashed with BCrypt and never stored, logged or returned;
 *  - every token (refresh, verification, reset) is random, stored only as a SHA-256 hash, single-purpose and expiring;
 *  - sign-in failures are generic and take the same time for known and unknown accounts (a dummy hash is checked);
 *  - "resend verification" and "forgot password" always answer the same, whether or not the address has an account;
 *  - a refresh token is rotated on every use; presenting an already-used one revokes the user's whole session family;
 *  - password reset / change and suspension revoke every refresh token of the account.
 * Database changes run in explicit transactions (TransactionTemplate); email is sent only AFTER the commit.
 */
@Service
public class AuthService {

    private static final Logger log = LoggerFactory.getLogger(AuthService.class);

    static final String INVALID_CREDENTIALS = "Invalid email/username or password.";
    private static final String SESSION_EXPIRED = "Your session has expired. Please sign in again.";
    private static final String BAD_VERIFICATION_LINK = "This verification link is invalid or has expired. Request a new one.";
    private static final String BAD_RESET_LINK = "This password reset link is invalid or has expired. Request a new one.";
    /** A second request with a just-rotated token is a race between two tabs, not theft. */
    private static final Duration REUSE_GRACE = Duration.ofSeconds(10);

    /** What the controller needs: the JSON body, and the raw refresh token that goes ONLY into the cookie. */
    public record Session(AuthResponses.SessionView body, String refreshToken, Duration refreshTtl) {
    }

    private record Recipient(String email, String fullName) {
    }

    private final UserRepository users;
    private final UserProfileRepository profiles;
    private final RefreshTokenRepository refreshTokens;
    private final EmailVerificationTokenRepository verificationTokens;
    private final PasswordResetTokenRepository resetTokens;
    private final PasswordEncoder encoder;
    private final PasswordPolicy passwordPolicy;
    private final AccountValidator validator;
    private final JwtService jwt;
    private final AuthSettings settings;
    private final RateLimiter limiter;
    private final AccountMailer mailer;
    private final AuditLogService audit;
    private final UserMapper mapper;
    private final AdminBootstrap bootstrap;
    private final TransactionTemplate tx;
    private final String dummyHash;

    public AuthService(UserRepository users, UserProfileRepository profiles, RefreshTokenRepository refreshTokens,
                       EmailVerificationTokenRepository verificationTokens, PasswordResetTokenRepository resetTokens,
                       PasswordEncoder encoder, PasswordPolicy passwordPolicy, AccountValidator validator,
                       JwtService jwt, AuthSettings settings, RateLimiter limiter, AccountMailer mailer,
                       AuditLogService audit, UserMapper mapper, AdminBootstrap bootstrap,
                       PlatformTransactionManager transactionManager) {
        this.users = users;
        this.profiles = profiles;
        this.refreshTokens = refreshTokens;
        this.verificationTokens = verificationTokens;
        this.resetTokens = resetTokens;
        this.encoder = encoder;
        this.passwordPolicy = passwordPolicy;
        this.validator = validator;
        this.jwt = jwt;
        this.settings = settings;
        this.limiter = limiter;
        this.mailer = mailer;
        this.audit = audit;
        this.mapper = mapper;
        this.bootstrap = bootstrap;
        this.tx = new TransactionTemplate(transactionManager);
        // Checked when the account does not exist, so "unknown user" costs the same time as "wrong password".
        this.dummyHash = encoder.encode("devlayers-timing-equalizer-" + OpaqueTokens.generate());
    }

    // ------------------------------------------------------------------ registration

    public AuthResponses.MessageView register(AuthRequests.Register request, String ip) {
        AccountValidator.NewAccount account = validator.validateRegistration(request);
        AuthSettings.Limit limit = settings.register();
        limiter.hit("register", ip, limit.limit(), limit.window());

        // Registration tells the person which of the two is taken (the form needs that). The cost is that it
        // reveals whether an address is registered; the per-IP limit above is the mitigation. See the README.
        List<String> conflicts = new ArrayList<>();
        if (users.existsByUsername(account.username())) {
            conflicts.add("username: this username is already taken");
        }
        if (users.existsByEmail(account.email())) {
            conflicts.add("email: an account with this email address already exists");
        }
        if (!conflicts.isEmpty()) {
            throw new DuplicateResourceException("That username or email address is already registered.", conflicts);
        }

        String passwordHash = encoder.encode(account.password());   // outside the transaction: BCrypt is slow on purpose
        String verificationToken = OpaqueTokens.generate();
        Instant now = Instant.now();
        try {
            tx.executeWithoutResult(status -> {
                User user = new User();
                user.setUsername(account.username());
                user.setEmail(account.email());
                user.setFullName(account.fullName());
                user.setPasswordHash(passwordHash);
                user.setRole(Role.USER);                       // ALWAYS: nobody can register as moderator or admin
                user.setAccountStatus(AccountStatus.ACTIVE);
                user.setEmailVerified(false);
                user.setTermsAcceptedAt(now);
                users.saveAndFlush(user);
                profiles.save(new UserProfile(user));
                verificationTokens.save(new EmailVerificationToken(user, OpaqueTokens.sha256(verificationToken),
                        now.plus(settings.verificationTtl())));
                audit.record(user.getId(), "USER_REGISTERED", "USER", String.valueOf(user.getId()), null);
            });
        } catch (DataIntegrityViolationException ex) {
            // Lost a race with another registration of the same username or email: the unique keys decide.
            throw new DuplicateResourceException("That username or email address is already registered.");
        }
        mailer.sendVerification(account.email(), account.fullName(), verificationToken);
        return new AuthResponses.MessageView("Account created. We sent a confirmation link to " + account.email()
                + ". Open it to verify your address, then sign in.");
    }

    // ------------------------------------------------------------------ sign in / sessions

    public Session login(AuthRequests.Login request, String ip) {
        String identifier = request == null ? "" : AccountValidator.normalizeEmail(request.identifier());
        String password = request == null || request.password() == null ? "" : request.password();
        if (identifier.isEmpty() || password.isEmpty()) {
            throw new ValidationFailedException(List.of("Enter your email or username and your password."));
        }
        AuthSettings.Limit perAccount = settings.loginPerAccount();
        AuthSettings.Limit perIp = settings.loginPerIp();
        String accountKey = identifier + "|" + ip;
        limiter.assertNotLimited("login-account", accountKey, perAccount.limit(), perAccount.window());
        limiter.assertNotLimited("login-ip", ip, perIp.limit(), perIp.window());

        User user = null;
        if (identifier.length() <= AccountValidator.MAX_EMAIL) {
            Optional<User> found = identifier.contains("@") ? users.findByEmail(identifier) : users.findByUsername(identifier);
            user = found.orElse(null);
        }
        boolean matches;
        if (password.length() > 200) {
            matches = false;   // nobody's real password; do not spend a hash on it
        } else if (user != null) {
            matches = encoder.matches(password, user.getPasswordHash());
        } else {
            encoder.matches(password, dummyHash);
            matches = false;
        }
        if (!matches) {
            limiter.record("login-account", accountKey, perAccount.window());
            limiter.record("login-ip", ip, perIp.window());
            if (user != null) {
                audit.recordIndependently(null, "LOGIN_FAILED", "USER", String.valueOf(user.getId()), null);
            }
            throw new UnauthorizedException(INVALID_CREDENTIALS);
        }
        if (user.getAccountStatus() != AccountStatus.ACTIVE) {
            audit.recordIndependently(user.getId(), "LOGIN_REFUSED_SUSPENDED", "USER", String.valueOf(user.getId()), null);
            throw new ForbiddenException("This account has been suspended. Contact the site administrators if you think this is a mistake.");
        }
        Long userId = user.getId();
        return tx.execute(status -> startSession(userId, true));
    }

    /** Rotates the refresh token the browser sent and returns a new session, or throws 401. */
    public Session refresh(String rawToken, String ip) {
        AuthSettings.Limit limit = settings.refresh();
        limiter.hit("refresh", ip, limit.limit(), limit.window());
        if (!OpaqueTokens.plausible(rawToken)) {
            throw new UnauthorizedException(SESSION_EXPIRED);
        }
        String hash = OpaqueTokens.sha256(rawToken);
        Rotation rotation = tx.execute(status -> rotate(hash));
        if (rotation == null || rotation.session() == null) {
            if (rotation != null && rotation.lostRace()) {
                throw new StaleRefreshTokenException(SESSION_EXPIRED);
            }
            throw new UnauthorizedException(SESSION_EXPIRED);
        }
        return rotation.session();
    }

    /** What one rotation attempt produced: a new session, a plain refusal, or a refusal because another tab won. */
    private record Rotation(Session session, boolean lostRace) {
        static final Rotation REFUSED = new Rotation(null, false);
        static final Rotation LOST_RACE = new Rotation(null, true);
    }

    /** Runs inside a transaction; never throws, so that revocations made here are still committed. */
    private Rotation rotate(String hash) {
        Instant now = Instant.now();
        RefreshToken current = refreshTokens.findByTokenHashForUpdate(hash).orElse(null);
        if (current == null) {
            return Rotation.REFUSED;
        }
        Long userId = current.getUser().getId();
        if (current.isRevoked()) {
            if (!current.isRotated()) {
                // Ended by a logout, a suspension or a password change: dead, but not evidence of theft. Refuse it
                // and leave the account's other sessions alone.
                return Rotation.REFUSED;
            }
            boolean raceBetweenTabs = current.getRevokedAt().plus(REUSE_GRACE).isAfter(now);
            if (raceBetweenTabs) {
                return Rotation.LOST_RACE;
            }
            // An old token came back after being replaced: assume it was stolen and end every session.
            refreshTokens.revokeAllForUser(userId, now);
            audit.record(userId, "REFRESH_TOKEN_REUSE", "USER", String.valueOf(userId),
                    "A replaced refresh token was presented again; all sessions of the account were revoked.");
            return Rotation.REFUSED;
        }
        if (current.isExpired(now)) {
            return Rotation.REFUSED;
        }
        if (current.getUser().getAccountStatus() != AccountStatus.ACTIVE) {
            refreshTokens.revokeAllForUser(userId, now);
            return Rotation.REFUSED;
        }
        current.rotate(now);
        return new Rotation(startSession(userId, false), false);
    }

    /** Must run inside a transaction. Issues a new refresh token and access token for the user. */
    private Session startSession(Long userId, boolean markLogin) {
        Instant now = Instant.now();
        // housekeeping first: this bulk delete clears the persistence context, so load the user afterwards
        refreshTokens.deleteExpiredForUser(userId, now.minus(Duration.ofDays(1)));
        User user = users.findById(userId).orElseThrow(() -> new UnauthorizedException(SESSION_EXPIRED));
        if (markLogin) {
            user.setLastLoginAt(now);
        }
        String refreshToken = OpaqueTokens.generate();
        refreshTokens.save(new RefreshToken(user, OpaqueTokens.sha256(refreshToken), now.plus(settings.refreshTokenTtl())));
        JwtService.AccessToken access = jwt.issue(user);
        AuthResponses.SessionView body = new AuthResponses.SessionView(access.value(), "Bearer",
                access.expiresInSeconds(), mapper.view(user));
        return new Session(body, refreshToken, settings.refreshTokenTtl());
    }

    /** Revokes the session the cookie belongs to. Never fails: signing out must always work. */
    public void logout(String rawToken) {
        if (!OpaqueTokens.plausible(rawToken)) {
            return;
        }
        String hash = OpaqueTokens.sha256(rawToken);
        tx.executeWithoutResult(status -> refreshTokens.findByTokenHash(hash).ifPresent(token -> {
            if (!token.isRevoked()) {
                token.revoke(Instant.now());
            }
        }));
    }

    public void logoutEverywhere(AuthUser principal) {
        tx.executeWithoutResult(status -> {
            refreshTokens.revokeAllForUser(principal.id(), Instant.now());
            audit.record(principal.id(), "LOGOUT_ALL", "USER", String.valueOf(principal.id()), null);
        });
    }

    public AuthResponses.UserView me(AuthUser principal) {
        User user = users.findById(principal.id()).orElseThrow(() -> new UnauthorizedException(SESSION_EXPIRED));
        return mapper.view(user);
    }

    // ------------------------------------------------------------------ email verification

    public void verifyEmail(AuthRequests.VerifyEmail request) {
        String raw = request == null ? null : request.token();
        if (!OpaqueTokens.plausible(raw)) {
            throw new InvalidRequestException(BAD_VERIFICATION_LINK);
        }
        String hash = OpaqueTokens.sha256(raw);
        Boolean verified = tx.execute(status -> {
            Instant now = Instant.now();
            EmailVerificationToken token = verificationTokens.findByTokenHash(hash).orElse(null);
            if (token == null || token.isUsed() || token.isExpired(now)) {
                return false;
            }
            token.markUsed(now);                           // single use
            User user = token.getUser();
            user.setEmailVerified(true);
            audit.record(user.getId(), "EMAIL_VERIFIED", "USER", String.valueOf(user.getId()), null);
            return true;
        });
        if (!Boolean.TRUE.equals(verified)) {
            throw new InvalidRequestException(BAD_VERIFICATION_LINK);
        }
        bootstrap.promoteIfEligible();   // the configured first administrator becomes one once their email is verified
    }

    /** Always completes without telling the caller whether the address has an account. */
    public void resendVerification(AuthRequests.EmailOnly request, String ip) {
        AuthSettings.Limit perIp = settings.emailActions();
        limiter.hit("email-actions", ip, perIp.limit(), perIp.window());
        String email = request == null ? "" : AccountValidator.normalizeEmail(request.email());
        if (!AccountValidator.looksLikeEmail(email) || !withinAddressBudget("resend-verification", email)) {
            return;
        }
        String token = OpaqueTokens.generate();
        Recipient recipient = tx.execute(status -> {
            User user = users.findByEmail(email).orElse(null);
            if (user == null || user.isEmailVerified() || user.getAccountStatus() != AccountStatus.ACTIVE) {
                return null;
            }
            Long userId = user.getId();
            Recipient to = new Recipient(user.getEmail(), user.getFullName());
            Instant now = Instant.now();
            verificationTokens.invalidateOutstanding(userId, now);       // only the newest link works
            verificationTokens.save(new EmailVerificationToken(users.getReferenceById(userId),
                    OpaqueTokens.sha256(token), now.plus(settings.verificationTtl())));
            return to;
        });
        if (recipient != null) {
            mailer.sendVerification(recipient.email(), recipient.fullName(), token);
        }
    }

    // ------------------------------------------------------------------ password reset and change

    /** Always completes without telling the caller whether the address has an account. */
    public void forgotPassword(AuthRequests.EmailOnly request, String ip) {
        AuthSettings.Limit perIp = settings.emailActions();
        limiter.hit("email-actions", ip, perIp.limit(), perIp.window());
        String email = request == null ? "" : AccountValidator.normalizeEmail(request.email());
        if (!AccountValidator.looksLikeEmail(email) || !withinAddressBudget("forgot-password", email)) {
            return;
        }
        String token = OpaqueTokens.generate();
        Recipient recipient = tx.execute(status -> {
            User user = users.findByEmail(email).orElse(null);
            if (user == null || user.getAccountStatus() != AccountStatus.ACTIVE) {
                return null;
            }
            Long userId = user.getId();
            Recipient to = new Recipient(user.getEmail(), user.getFullName());
            Instant now = Instant.now();
            resetTokens.invalidateOutstanding(userId, now);              // only the newest link works
            resetTokens.save(new PasswordResetToken(users.getReferenceById(userId), OpaqueTokens.sha256(token),
                    now.plus(settings.resetTtl())));
            audit.record(userId, "PASSWORD_RESET_REQUESTED", "USER", String.valueOf(userId), null);
            return to;
        });
        if (recipient != null) {
            mailer.sendPasswordReset(recipient.email(), recipient.fullName(), token);
        }
    }

    public void resetPassword(AuthRequests.ResetPassword request) {
        String raw = request == null ? null : request.token();
        if (!OpaqueTokens.plausible(raw)) {
            throw new InvalidRequestException(BAD_RESET_LINK);
        }
        String password = request.password() == null ? "" : request.password();
        if (!password.equals(request.confirmPassword())) {
            throw new ValidationFailedException(List.of("confirmPassword: does not match the password"));
        }
        String hash = OpaqueTokens.sha256(raw);
        Recipient recipient = tx.execute(status -> {
            Instant now = Instant.now();
            PasswordResetToken token = resetTokens.findByTokenHash(hash).orElse(null);
            if (token == null || token.isUsed() || token.isExpired(now) || token.getUser().getAccountStatus() != AccountStatus.ACTIVE) {
                return null;
            }
            User user = token.getUser();
            List<String> problems = passwordPolicy.problems(password, user.getUsername(), user.getEmail());
            if (!problems.isEmpty()) {
                // Rolls back, so the link stays usable and the person can try a better password.
                throw new ValidationFailedException(prefixed("password: ", problems));
            }
            Long userId = user.getId();
            Recipient to = new Recipient(user.getEmail(), user.getFullName());
            token.markUsed(now);                                          // single use
            user.setPasswordHash(encoder.encode(password));
            resetTokens.invalidateOutstanding(userId, now);               // flushes the changes above first
            refreshTokens.revokeAllForUser(userId, now);                  // every session ends
            audit.record(userId, "PASSWORD_RESET", "USER", String.valueOf(userId), "all sessions were revoked");
            return to;
        });
        if (recipient == null) {
            throw new InvalidRequestException(BAD_RESET_LINK);
        }
        mailer.sendPasswordChanged(recipient.email(), recipient.fullName());
    }

    /** Verifies the current password, sets a new one, ends the other sessions and starts a fresh one for this device. */
    public Session changePassword(AuthUser principal, AuthRequests.ChangePassword request) {
        AuthSettings.Limit limit = settings.passwordChange();
        String key = "user-" + principal.id();
        limiter.assertNotLimited("password-change", key, limit.limit(), limit.window());
        if (request == null) {
            throw new ValidationFailedException(List.of("a request body is required"));
        }
        String current = request.currentPassword() == null ? "" : request.currentPassword();
        String next = request.newPassword() == null ? "" : request.newPassword();
        List<String> problems = new ArrayList<>();
        if (current.isEmpty()) {
            problems.add("currentPassword: is required");
        }
        if (!next.equals(request.confirmPassword())) {
            problems.add("confirmPassword: does not match the new password");
        }
        if (!problems.isEmpty()) {
            throw new ValidationFailedException(problems);
        }

        Object[] outcome = new Object[2];   // [0] Session, [1] Recipient: filled inside the transaction
        tx.executeWithoutResult(status -> {
            User user = users.findById(principal.id()).orElseThrow(() -> new UnauthorizedException(SESSION_EXPIRED));
            if (!encoder.matches(current, user.getPasswordHash())) {
                limiter.record("password-change", key, limit.window());
                throw new ValidationFailedException(List.of("currentPassword: is incorrect"));
            }
            List<String> policy = passwordPolicy.problems(next, user.getUsername(), user.getEmail());
            if (encoder.matches(next, user.getPasswordHash())) {
                policy = new ArrayList<>(policy);
                policy.add("must be different from your current password");
            }
            if (!policy.isEmpty()) {
                throw new ValidationFailedException(prefixed("newPassword: ", policy));
            }
            Instant now = Instant.now();
            Long userId = user.getId();
            outcome[1] = new Recipient(user.getEmail(), user.getFullName());
            user.setPasswordHash(encoder.encode(next));
            refreshTokens.revokeAllForUser(userId, now);                  // flushes the new hash, then revokes
            audit.record(userId, "PASSWORD_CHANGED", "USER", String.valueOf(userId), "all other sessions were revoked");
            outcome[0] = startSession(userId, false);
        });
        Recipient recipient = (Recipient) outcome[1];
        mailer.sendPasswordChanged(recipient.email(), recipient.fullName());
        return (Session) outcome[0];
    }

    // ------------------------------------------------------------------ helpers

    /** Per-address budget for emails we would send; when it is used up we silently send nothing (no enumeration). */
    private boolean withinAddressBudget(String scope, String email) {
        AuthSettings.Limit limit = settings.emailPerAddress();
        try {
            limiter.hit(scope, email, limit.limit(), limit.window());
            return true;
        } catch (TooManyRequestsException ex) {
            return false;
        }
    }

    private static List<String> prefixed(String prefix, List<String> problems) {
        return problems.stream().map(problem -> prefix + problem).toList();
    }

    /** Used by tests and admin tooling: how many refresh sessions are currently valid for a user. */
    public long activeSessions(Long userId) {
        return refreshTokens.countActiveForUser(userId, Instant.now());
    }

    /** Looks a user up for callers that need an existence check with a proper 404. */
    User requireUser(Long id) {
        return users.findById(id).orElseThrow(() -> new ResourceNotFoundException("User not found"));
    }
}
