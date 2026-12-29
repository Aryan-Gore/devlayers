package com.componentlibrary.account.mail;

import com.componentlibrary.security.AuthSettings;
import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mock.env.MockEnvironment;

import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentCaptor.forClass;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

/** How mail is configured, what the messages say, and that nothing secret ends up in a place it should not. */
class MailTest {

    private static final String SECRET = "unit-test-secret-that-is-long-enough-0123456789";

    private static MockEnvironment env() {
        return new MockEnvironment().withProperty("app.auth.jwt-secret", SECRET);
    }

    private final MailConfig config = new MailConfig();

    // ------------------------------------------------------------------ choosing the mode

    @Test
    void logModeIsTheDefaultOutsideProduction() {
        assertThat(config.mailService(new MockEnvironment())).isInstanceOf(DevMailService.class);
        assertThat(config.mailService(new MockEnvironment().withProperty("app.mail.mode", " LOG "))).isInstanceOf(DevMailService.class);
    }

    @Test
    void logModeRefusesToRunInProductionBecauseItPrintsWorkingLinks() {
        MockEnvironment production = new MockEnvironment();
        production.setActiveProfiles("prod");

        assertThatThrownBy(() -> config.mailService(production)).isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("MAIL_MODE=log").hasMessageContaining("MAIL_MODE=smtp");
    }

    @Test
    void anUnknownModeIsRefused() {
        assertThatThrownBy(() -> config.mailService(new MockEnvironment().withProperty("app.mail.mode", "sendgrid")))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("MAIL_MODE must be 'smtp' or 'log'");
    }

    @Test
    void smtpModeNeedsAHostAndASender() {
        MockEnvironment noHost = new MockEnvironment().withProperty("app.mail.mode", "smtp").withProperty("app.mail.from", "a@b.test");
        MockEnvironment noFrom = new MockEnvironment().withProperty("app.mail.mode", "smtp").withProperty("app.mail.host", "smtp.example.test");

        assertThatThrownBy(() -> config.mailService(noHost)).isInstanceOf(IllegalStateException.class).hasMessageContaining("MAIL_HOST");
        assertThatThrownBy(() -> config.mailService(noFrom)).isInstanceOf(IllegalStateException.class).hasMessageContaining("MAIL_FROM");
    }

    @Test
    void smtpAuthenticationNeedsAUsername() {
        MockEnvironment env = new MockEnvironment().withProperty("app.mail.mode", "smtp")
                .withProperty("app.mail.host", "smtp.example.test").withProperty("app.mail.from", "no-reply@example.test")
                .withProperty("app.mail.smtp-auth", "true");

        assertThatThrownBy(() -> config.mailService(env)).isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("MAIL_USERNAME");
    }

    @Test
    void aCompleteSmtpConfigurationBuildsAnSmtpService() {
        MockEnvironment env = new MockEnvironment().withProperty("app.mail.mode", "smtp")
                .withProperty("app.mail.host", "smtp.example.test").withProperty("app.mail.port", "2525")
                .withProperty("app.mail.from", "no-reply@example.test").withProperty("app.mail.username", "mailer")
                .withProperty("app.mail.password", "not-a-real-password");

        assertThat(config.mailService(env)).isInstanceOf(SmtpMailService.class);
        // a local mail catcher without TLS or login (the Docker Compose setup) is accepted too
        assertThat(config.mailService(new MockEnvironment().withProperty("app.mail.mode", "smtp")
                .withProperty("app.mail.host", "mailpit").withProperty("app.mail.port", "1025")
                .withProperty("app.mail.from", "no-reply@devlayers.local").withProperty("app.mail.smtp-auth", "false")
                .withProperty("app.mail.starttls", "false"))).isInstanceOf(SmtpMailService.class);
    }

    @Test
    void theSmtpServiceHandsTheMessageToTheSenderWithTheConfiguredFromAddress() {
        JavaMailSender sender = mock(JavaMailSender.class);

        new SmtpMailService(sender, "no-reply@example.test").send(new MailMessage("ada@example.test", "Hello", "Body text"));

        var captor = forClass(SimpleMailMessage.class);
        verify(sender).send(captor.capture());
        SimpleMailMessage sent = captor.getValue();
        assertThat(sent.getFrom()).isEqualTo("no-reply@example.test");
        assertThat(sent.getTo()).containsExactly("ada@example.test");
        assertThat(sent.getSubject()).isEqualTo("Hello");
        assertThat(sent.getText()).isEqualTo("Body text");
    }

    // ------------------------------------------------------------------ the development outbox

    @Test
    void theDevelopmentOutboxKeepsMessagesOldestFirstAndIsBounded() {
        DevMailService dev = new DevMailService(new MockEnvironment());
        for (int i = 0; i < 250; i++) {
            dev.send(new MailMessage("a@b.test", "subject " + i, "body"));
        }

        List<MailMessage> outbox = dev.outbox();
        assertThat(outbox).hasSize(200);
        assertThat(outbox.get(0).subject()).isEqualTo("subject 50");
        assertThat(outbox.get(199).subject()).isEqualTo("subject 249");
        dev.clear();
        assertThat(dev.outbox()).isEmpty();
    }

    // ------------------------------------------------------------------ the messages

    private static final class Capture implements MailService {
        final List<MailMessage> sent = new ArrayList<>();

        @Override
        public void send(MailMessage message) {
            sent.add(message);
        }
    }

    private AccountMailer mailer(Capture capture, String frontendUrl) {
        MockEnvironment env = env().withProperty("app.frontend-url", frontendUrl);
        return new AccountMailer(capture, new MailDispatcher(false), new AuthSettings(env));
    }

    @Test
    void theVerificationMailCarriesAOneTimeLinkToTheFrontend() {
        Capture capture = new Capture();

        mailer(capture, "https://devlayers.example.com/").sendVerification("ada@example.test", "Ada Lovelace", "TOKEN-123");

        MailMessage mail = capture.sent.get(0);
        assertThat(mail.to()).isEqualTo("ada@example.test");
        assertThat(mail.subject()).isEqualTo("Confirm your DevLayers email address");
        assertThat(mail.body()).startsWith("Hi Ada,")
                .contains("https://devlayers.example.com/verify-email?token=TOKEN-123")
                .contains("expires in 24 hours").doesNotContain("//verify-email");
    }

    @Test
    void thePasswordResetMailCarriesAOneTimeLinkAndNeverAPassword() {
        Capture capture = new Capture();

        mailer(capture, "http://localhost:5173").sendPasswordReset("ada@example.test", "Ada Lovelace", "TOKEN-456");

        MailMessage mail = capture.sent.get(0);
        assertThat(mail.subject()).isEqualTo("Reset your DevLayers password");
        assertThat(mail.body()).contains("http://localhost:5173/reset-password?token=TOKEN-456")
                .contains("expires in 60 minutes").contains("your password has not changed")
                .doesNotContainIgnoringCase("your new password is");
    }

    @Test
    void thePasswordChangedNoticeTellsTheOwnerWhatToDoIfItWasNotThem() {
        Capture capture = new Capture();

        mailer(capture, "http://localhost:5173").sendPasswordChanged("ada@example.test", null);

        MailMessage mail = capture.sent.get(0);
        assertThat(mail.subject()).isEqualTo("Your DevLayers password was changed");
        assertThat(mail.body()).startsWith("Hi there,").contains("http://localhost:5173/forgot-password");
    }

    @Test
    void aVeryLongFirstNameIsShortened() {
        Capture capture = new Capture();

        mailer(capture, "http://localhost:5173").sendVerification("a@b.test", "N".repeat(200) + " Surname", "T");

        assertThat(capture.sent.get(0).body()).startsWith("Hi " + "N".repeat(40) + ",");
    }

    @Test
    void aFailingMailServerNeverChangesWhatTheCallerSeesAndNeverLeaksTheLink() {
        MailService failing = message -> {
            throw new IllegalStateException("connection refused while sending " + message.body());
        };
        AccountMailer mailer = new AccountMailer(failing, new MailDispatcher(false),
                new AuthSettings(env().withProperty("app.frontend-url", "http://localhost:5173")));

        Logger logger = (Logger) LoggerFactory.getLogger(AccountMailer.class);
        Level previousLevel = logger.getLevel();
        logger.setLevel(Level.WARN);   // whatever an earlier Spring context configured, warnings must be captured here
        ListAppender<ILoggingEvent> logged = new ListAppender<>();
        logged.start();
        logger.addAppender(logged);
        try {
            // none of these throws: the endpoint answers the same whether or not the mail went out
            mailer.sendVerification("ada@example.test", "Ada", "SECRET-TOKEN");
            mailer.sendPasswordReset("ada@example.test", "Ada", "SECRET-TOKEN");
            mailer.sendPasswordChanged("ada@example.test", "Ada");
        } finally {
            logger.detachAppender(logged);
            logger.setLevel(previousLevel);
        }

        assertThat(logged.list).hasSize(3).allSatisfy(event -> {
            assertThat(event.getFormattedMessage()).startsWith("Could not send the ")
                    .doesNotContain("SECRET-TOKEN").doesNotContain("verify-email").doesNotContain("reset-password")
                    .doesNotContain("connection refused").doesNotContain("ada@example.test");
            assertThat(event.getThrowableProxy()).as("a stack trace would repeat the exception message, link included").isNull();
        });
    }
}
