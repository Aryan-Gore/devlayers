package com.componentlibrary.account;

import com.componentlibrary.entity.AccountStatus;
import com.componentlibrary.entity.Role;
import com.componentlibrary.entity.User;
import com.componentlibrary.repository.UserRepository;
import com.componentlibrary.security.AuthSettings;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * How the FIRST administrator comes to exist, without a default password and without any open endpoint.
 *
 * The operator sets BOOTSTRAP_ADMIN_EMAIL to the address of the person who should be the first administrator.
 * That person registers normally and verifies the address (proving they control the mailbox). The moment that
 * is true, and ONLY while the system has no administrator at all, the account is promoted once and the event is
 * written to the audit log. After that the variable does nothing and should be removed. No password is ever
 * placed in configuration, and registration can never produce a moderator or an administrator.
 */
@Component
public class AdminBootstrap implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(AdminBootstrap.class);

    private final UserRepository users;
    private final AuthSettings settings;
    private final AuditLogService audit;

    public AdminBootstrap(UserRepository users, AuthSettings settings, AuditLogService audit) {
        this.users = users;
        this.settings = settings;
        this.audit = audit;
    }

    /**
     * At startup: covers the case where the person registered and verified before the variable was set.
     * Transactional itself because the call below is a self-invocation, which bypasses the proxy of
     * promoteIfEligible(): without this the role change would never be written.
     */
    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        promoteIfEligible();
    }

    /** @return true when an account was promoted by this call. */
    @Transactional
    public boolean promoteIfEligible() {
        String email = settings.bootstrapAdminEmail();
        if (email.isEmpty() || users.countByRole(Role.ADMIN) > 0) {
            return false;
        }
        User user = users.findByEmail(email).orElse(null);
        if (user == null) {
            log.info("BOOTSTRAP_ADMIN_EMAIL is set but nobody has registered with that address yet.");
            return false;
        }
        if (!user.isEmailVerified() || user.getAccountStatus() != AccountStatus.ACTIVE) {
            log.info("The BOOTSTRAP_ADMIN_EMAIL account exists but its email address is not verified yet.");
            return false;
        }
        user.setRole(Role.ADMIN);
        audit.record(null, "ADMIN_BOOTSTRAPPED", "USER", String.valueOf(user.getId()),
                "First administrator created from BOOTSTRAP_ADMIN_EMAIL.");
        log.warn("The first administrator account was created from BOOTSTRAP_ADMIN_EMAIL. Remove that variable now.");
        return true;
    }
}
