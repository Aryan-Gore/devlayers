package com.componentlibrary.account.mail;

/** Sends one email. Implementations: {@link DevMailService} (log mode, local development only) and {@link SmtpMailService}. */
public interface MailService {

    /** @throws RuntimeException when the message could not be handed over; callers log it and carry on. */
    void send(MailMessage message);
}
