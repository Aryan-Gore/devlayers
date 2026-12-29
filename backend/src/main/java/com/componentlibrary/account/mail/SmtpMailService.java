package com.componentlibrary.account.mail;

import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;

/** Delivers mail through the SMTP server configured with MAIL_HOST / MAIL_PORT / MAIL_USERNAME / MAIL_PASSWORD. */
public class SmtpMailService implements MailService {

    private final JavaMailSender sender;
    private final String from;

    public SmtpMailService(JavaMailSender sender, String from) {
        this.sender = sender;
        this.from = from;
    }

    @Override
    public void send(MailMessage message) {
        SimpleMailMessage mail = new SimpleMailMessage();
        mail.setFrom(from);
        mail.setTo(message.to());
        mail.setSubject(message.subject());
        mail.setText(message.body());
        sender.send(mail);
    }
}
