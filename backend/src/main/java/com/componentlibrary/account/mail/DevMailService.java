package com.componentlibrary.account.mail;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;

/**
 * Development-only "mail server": nothing is sent. The message (including its one-time link) is written to the
 * application log and kept in a small in-memory outbox that the tests read. Because the log then contains working
 * verification and reset links, this mode REFUSES to start under the production profile.
 */
public class DevMailService implements MailService {

    private static final Logger log = LoggerFactory.getLogger(DevMailService.class);
    private static final int MAX_KEPT = 200;

    private final Deque<MailMessage> outbox = new ArrayDeque<>();

    public DevMailService(Environment env) {
        if (env.acceptsProfiles(Profiles.of("prod"))) {
            throw new IllegalStateException("MAIL_MODE=log prints verification and password-reset links to the log and is "
                    + "for local development only. Set MAIL_MODE=smtp (and MAIL_HOST, MAIL_FROM, ...) for production.");
        }
        log.warn("Email is in LOG mode: messages are written to this log and NOT delivered (development only).");
    }

    @Override
    public synchronized void send(MailMessage message) {
        log.info("DEV MAIL (not delivered)\n  to: {}\n  subject: {}\n{}", message.to(), message.subject(), message.body());
        outbox.addLast(message);
        while (outbox.size() > MAX_KEPT) {
            outbox.removeFirst();
        }
    }

    /** Oldest first. */
    public synchronized List<MailMessage> outbox() {
        return new ArrayList<>(outbox);
    }

    public synchronized void clear() {
        outbox.clear();
    }
}
