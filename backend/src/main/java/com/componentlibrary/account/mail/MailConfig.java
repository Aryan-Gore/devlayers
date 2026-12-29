package com.componentlibrary.account.mail;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.mail.javamail.JavaMailSenderImpl;

import java.util.Locale;
import java.util.Properties;

/**
 * Chooses how email leaves the application: MAIL_MODE=smtp (a real SMTP server, required in production) or
 * MAIL_MODE=log (development only, the default). Credentials come from the environment, never from source code.
 *
 * The SMTP client is built here from the app.mail.* settings and is deliberately NOT a Spring bean: Spring Boot's
 * mail auto-configuration (and its health check, which would report the whole application DOWN when no mail
 * server is configured) therefore never switches on.
 */
@Configuration
public class MailConfig {

    private static final Logger log = LoggerFactory.getLogger(MailConfig.class);

    @Bean
    public MailService mailService(Environment env) {
        String mode = env.getProperty("app.mail.mode", "log").trim().toLowerCase(Locale.ROOT);
        switch (mode) {
            case "log":
                return new DevMailService(env);
            case "smtp":
                return smtp(env);
            default:
                throw new IllegalStateException("MAIL_MODE must be 'smtp' or 'log' (was '" + mode + "').");
        }
    }

    private static MailService smtp(Environment env) {
        String host = env.getProperty("app.mail.host", "").trim();
        String from = env.getProperty("app.mail.from", "").trim();
        if (host.isEmpty()) {
            throw new IllegalStateException("MAIL_MODE=smtp needs MAIL_HOST (and usually MAIL_PORT, MAIL_USERNAME, MAIL_PASSWORD).");
        }
        if (from.isEmpty()) {
            throw new IllegalStateException("MAIL_MODE=smtp needs MAIL_FROM, the sender address of the emails.");
        }
        int port = env.getProperty("app.mail.port", Integer.class, 587);
        String username = env.getProperty("app.mail.username", "").trim();
        String password = env.getProperty("app.mail.password", "");
        boolean auth = env.getProperty("app.mail.smtp-auth", Boolean.class, !username.isEmpty());
        boolean startTls = env.getProperty("app.mail.starttls", Boolean.class, Boolean.TRUE);
        boolean ssl = env.getProperty("app.mail.ssl", Boolean.class, Boolean.FALSE);
        if (auth && username.isEmpty()) {
            throw new IllegalStateException("MAIL_SMTP_AUTH is true but MAIL_USERNAME is empty.");
        }
        if (!startTls && !ssl) {
            log.warn("SMTP without TLS (MAIL_STARTTLS=false, MAIL_SSL=false): fine for a local test mail catcher, "
                    + "never for a real mail server.");
        }

        JavaMailSenderImpl sender = new JavaMailSenderImpl();
        sender.setHost(host);
        sender.setPort(port);
        if (!username.isEmpty()) {
            sender.setUsername(username);
            sender.setPassword(password);
        }
        Properties props = sender.getJavaMailProperties();
        props.put("mail.transport.protocol", "smtp");
        props.put("mail.smtp.auth", String.valueOf(auth));
        props.put("mail.smtp.starttls.enable", String.valueOf(startTls));
        props.put("mail.smtp.ssl.enable", String.valueOf(ssl));
        props.put("mail.smtp.connectiontimeout", "5000");
        props.put("mail.smtp.timeout", "5000");
        props.put("mail.smtp.writetimeout", "5000");
        return new SmtpMailService(sender, from);
    }
}
