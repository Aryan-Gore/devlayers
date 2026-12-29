package com.componentlibrary.account;

import com.componentlibrary.dto.request.AuthRequests;
import com.componentlibrary.exception.ValidationFailedException;
import com.componentlibrary.security.PasswordPolicy;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class AccountValidatorTest {

    private static final String PASSWORD = "Correct-horse-42";

    private final AccountValidator validator = new AccountValidator(new PasswordPolicy());

    private static AuthRequests.Register register(String name, String username, String email, String password,
                                                   String confirm, Boolean terms) {
        return new AuthRequests.Register(name, username, email, password, confirm, terms);
    }

    private static AuthRequests.Register valid() {
        return register("Ada Lovelace", "ada_l", "ada@example.test", PASSWORD, PASSWORD, true);
    }

    private List<String> problemsOf(AuthRequests.Register request) {
        ValidationFailedException failure = null;
        try {
            validator.validateRegistration(request);
        } catch (ValidationFailedException ex) {
            failure = ex;
        }
        assertThat(failure).as("the request should have been refused").isNotNull();
        return failure.getDetails();
    }

    @Test
    void aValidRegistrationIsReturnedNormalized() {
        AccountValidator.NewAccount account = validator.validateRegistration(
                register("  Ada    Lovelace ", "  ADA_L ", "  Ada@Example.TEST ", PASSWORD, PASSWORD, true));

        assertThat(account.fullName()).isEqualTo("Ada Lovelace");
        assertThat(account.username()).isEqualTo("ada_l");
        assertThat(account.email()).isEqualTo("ada@example.test");
        assertThat(account.password()).isEqualTo(PASSWORD);   // returned untouched: it is hashed next, never trimmed
    }

    @Test
    void aPasswordKeepsItsSpaces() {
        String spaced = " correct horse 42 ";

        assertThat(validator.validateRegistration(register("Ada Lovelace", "ada_l", "ada@example.test", spaced, spaced, true))
                .password()).isEqualTo(spaced);
    }

    @Test
    void anEmptyRequestReportsEveryMissingThing() {
        assertThat(problemsOf(register(null, null, null, null, null, null))).contains(
                "fullName: is required", "username: is required", "email: is required", "password: is required",
                "confirmPassword: does not match the password",
                "acceptTerms: you must accept the terms to create an account");
        assertThat(problemsOf(null)).containsExactly("a request body is required");
    }

    @Test
    void theTermsMustBeAcceptedExplicitly() {
        for (Boolean terms : new Boolean[]{null, Boolean.FALSE}) {
            assertThat(problemsOf(register("Ada Lovelace", "ada_l", "ada@example.test", PASSWORD, PASSWORD, terms)))
                    .containsExactly("acceptTerms: you must accept the terms to create an account");
        }
    }

    @Test
    void theConfirmationMustMatchExactly() {
        assertThat(problemsOf(register("Ada Lovelace", "ada_l", "ada@example.test", PASSWORD, PASSWORD + " ", true)))
                .containsExactly("confirmPassword: does not match the password");
    }

    @Test
    void usernamesFollowThePattern() {
        String message = "username: use 3 to 30 letters, digits, hyphens or underscores, starting with a letter or digit";
        for (String bad : new String[]{"ab", "a".repeat(31), "-ada", "_ada", "ada lovelace", "ada.l", "adä", "ada@x", "ada/x"}) {
            assertThat(problemsOf(register("Ada Lovelace", bad, "ada@example.test", PASSWORD, PASSWORD, true)))
                    .as(bad).contains(message);
        }
        for (String good : new String[]{"abc", "a".repeat(30), "ada-l", "ada_l", "9lives", "A-B_c"}) {
            assertThat(validator.validateRegistration(register("Ada Lovelace", good, "ada@example.test", PASSWORD, PASSWORD, true))
                    .username()).isEqualTo(good.toLowerCase());
        }
    }

    @Test
    void reservedUsernamesAreRefused() {
        for (String reserved : new String[]{"admin", "ADMIN", "root", "moderator", "api", "dashboard", "support", "devlayers"}) {
            assertThat(problemsOf(register("Ada Lovelace", reserved, "ada@example.test", PASSWORD, PASSWORD, true)))
                    .as(reserved).contains("username: this username is reserved, please choose another");
        }
    }

    @Test
    void emailAddressesMustLookLikeEmailAddresses() {
        for (String bad : new String[]{"ada", "ada@", "@example.test", "ada@example", "ada@@example.test", "a b@example.test",
                ".ada@example.test", "ada.@example.test", "a..da@example.test", "ada@example..test", "ada@-.test",
                "<ada>@example.test", "ada@example.t"}) {
            assertThat(problemsOf(register("Ada Lovelace", "ada_l", bad, PASSWORD, PASSWORD, true)))
                    .as(bad).contains("email: enter a valid email address");
        }
        for (String good : new String[]{"ada@example.test", "o'brien+tag@sub.example.co.uk", "A.B-c_d@Example.COM"}) {
            assertThat(validator.validateRegistration(register("Ada Lovelace", "ada_l", good, PASSWORD, PASSWORD, true)).email())
                    .isEqualTo(good.toLowerCase());
        }
    }

    @Test
    void anAddressLongerThanTheLimitIsRefused() {
        String tooLong = "a".repeat(64) + "@" + ("b".repeat(60) + ".").repeat(4) + "com";

        assertThat(problemsOf(register("Ada Lovelace", "ada_l", tooLong, PASSWORD, PASSWORD, true)))
                .contains("email: at most 254 characters");
    }

    @Test
    void passwordProblemsAreReportedWithTheFieldName() {
        assertThat(problemsOf(register("Ada Lovelace", "ada_l", "ada@example.test", "short1", "short1", true)))
                .contains("password: must be at least 10 characters long");
        assertThat(problemsOf(register("Ursula Le Guin", "ursula", "u@example.test", "Ursula-rocks-2026", "Ursula-rocks-2026", true)))
                .contains("password: must not contain your username");
    }

    @Test
    void namesNeedALetterAndAReasonableLength() {
        for (String bad : new String[]{"", "A", "1234", "a".repeat(81), "Ada\u0007Lovelace"}) {
            assertThat(problemsOf(register(bad, "ada_l", "ada@example.test", PASSWORD, PASSWORD, true)))
                    .as(bad).anyMatch(problem -> problem.startsWith("fullName: "));
        }
        assertThat(validator.validateRegistration(register("Åsa Öberg-Lindqvist", "asa_o", "asa@example.test", PASSWORD, PASSWORD, true))
                .fullName()).isEqualTo("Åsa Öberg-Lindqvist");
    }

    @Test
    void theNormalizersAreNullSafe() {
        assertThat(AccountValidator.normalizeEmail(null)).isEmpty();
        assertThat(AccountValidator.normalizeEmail("  A@B.Com ")).isEqualTo("a@b.com");
        assertThat(AccountValidator.normalizeUsername(null)).isEmpty();
        assertThat(AccountValidator.normalizeUsername(" Ada ")).isEqualTo("ada");
        assertThat(AccountValidator.looksLikeEmail("ada@example.test")).isTrue();
        assertThat(AccountValidator.looksLikeEmail("ada")).isFalse();
        assertThat(AccountValidator.looksLikeEmail(null)).isFalse();
    }

    @Test
    void theValidatorNeverThrowsAnythingButValidationFailures() {
        assertThatThrownBy(() -> validator.validateRegistration(register("", "", "", "", "", false)))
                .isInstanceOf(ValidationFailedException.class);
    }
}
