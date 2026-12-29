package com.componentlibrary.account.mail;

/** A plain-text email. The body may contain a one-time link, so it must never be written to logs outside dev mode. */
public record MailMessage(String to, String subject, String body) {
}
