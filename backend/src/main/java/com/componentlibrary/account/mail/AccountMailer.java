package com.componentlibrary.account.mail;

import com.componentlibrary.security.AuthSettings;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * The emails the account system sends. They are plain text, never contain a password, and carry a one-time link
 * to the frontend (FRONTEND_URL). Failures are logged WITHOUT the message body (it holds the link) and never
 * change what the caller answers, so the endpoints cannot be used to find out which addresses have accounts.
 */
@Service
public class AccountMailer {

    private static final Logger log = LoggerFactory.getLogger(AccountMailer.class);

    private final MailService mail;
    private final MailDispatcher dispatcher;
    private final AuthSettings settings;

    public AccountMailer(MailService mail, MailDispatcher dispatcher, AuthSettings settings) {
        this.mail = mail;
        this.dispatcher = dispatcher;
        this.settings = settings;
    }

    public void sendVerification(String to, String fullName, String token) {
        String link = settings.frontendUrl() + "/verify-email?token=" + token;
        long hours = settings.verificationTtl().toHours();
        String body = "Hi " + firstName(fullName) + ",\n\n"
                + "Welcome to DevLayers! Please confirm your email address so you can contribute components:\n\n"
                + link + "\n\n"
                + "The link works once and expires in " + hours + " hours.\n"
                + "If you did not create a DevLayers account, you can ignore this email.\n\n"
                + "The DevLayers team\n";
        deliver("verification", new MailMessage(to, "Confirm your DevLayers email address", body));
    }

    public void sendPasswordReset(String to, String fullName, String token) {
        String link = settings.frontendUrl() + "/reset-password?token=" + token;
        long minutes = settings.resetTtl().toMinutes();
        String body = "Hi " + firstName(fullName) + ",\n\n"
                + "We received a request to reset your DevLayers password. Choose a new one here:\n\n"
                + link + "\n\n"
                + "The link works once and expires in " + minutes + " minutes.\n"
                + "If you did not ask for this, ignore this email: your password has not changed.\n\n"
                + "The DevLayers team\n";
        deliver("password reset", new MailMessage(to, "Reset your DevLayers password", body));
    }

    public void sendPasswordChanged(String to, String fullName) {
        String body = "Hi " + firstName(fullName) + ",\n\n"
                + "The password of your DevLayers account was just changed, and you were signed out of your other devices.\n"
                + "If this was you, there is nothing to do. If it was not, reset your password now at "
                + settings.frontendUrl() + "/forgot-password and contact the site administrators.\n\n"
                + "The DevLayers team\n";
        deliver("password changed", new MailMessage(to, "Your DevLayers password was changed", body));
    }

    private void deliver(String kind, MailMessage message) {
        dispatcher.dispatch(() -> {
            try {
                mail.send(message);
            } catch (RuntimeException ex) {
                // No body, no token: only what kind of mail failed and why.
                log.warn("Could not send the {} email: {}", kind, ex.getClass().getSimpleName());
            }
        });
    }

    private static String firstName(String fullName) {
        if (fullName == null || fullName.isBlank()) {
            return "there";
        }
        String first = fullName.trim().split("\\s+")[0];
        return first.length() > 40 ? first.substring(0, 40) : first;
    }
}
