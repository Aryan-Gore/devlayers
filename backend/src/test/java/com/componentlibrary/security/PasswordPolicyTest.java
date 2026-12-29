package com.componentlibrary.security;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class PasswordPolicyTest {

    private final PasswordPolicy policy = new PasswordPolicy();

    private List<String> problems(String password) {
        return policy.problems(password, "ada", "ada@example.test");
    }

    @Test
    void aGoodPasswordHasNoProblems() {
        assertThat(problems("Correct-horse-42")).isEmpty();
        assertThat(problems("correct horse battery 9")).isEmpty();          // a passphrase with spaces is welcome
        assertThat(problems("Zażółć-gęślą-jaźń-7")).isEmpty();              // and so is any script
    }

    @Test
    void nothingAtAllIsRequired() {
        assertThat(problems(null)).containsExactly("is required");
        assertThat(problems("")).containsExactly("is required");
    }

    @Test
    void lengthIsCountedInCharactersAtTheBottomAndInBytesAtTheTop() {
        assertThat(problems("Abcdefgh1")).contains("must be at least 10 characters long");
        assertThat(problems("Abcdefghi1")).doesNotContain("must be at least 10 characters long");

        assertThat(problems("aB3-".repeat(18))).doesNotContain("must be at most 72 bytes long (about 72 characters)");   // 72 bytes
        assertThat(problems("aB3-".repeat(18) + "x")).contains("must be at most 72 bytes long (about 72 characters)");    // 73 bytes
        // 41 characters, but 81 bytes: BCrypt would silently ignore the tail
        assertThat(problems("é".repeat(40) + "7")).contains("must be at most 72 bytes long (about 72 characters)");
    }

    @Test
    void aLetterAndADigitAreRequired() {
        assertThat(problems("Correct-horse-abc")).contains("must contain at least one digit");
        assertThat(problems("1234567-8901")).contains("must contain at least one letter");
    }

    @Test
    void controlCharactersAreRefused() {
        assertThat(problems("Correct-horse-4\u0007")).contains("must not contain control characters");
        assertThat(problems("Correct-horse-4\n")).contains("must not contain control characters");
    }

    @Test
    void oneRepeatedSymbolIsTooRepetitive() {
        assertThat(problems("aaaaaaaaaa1")).contains("is too repetitive");
        assertThat(problems("abababababab1")).contains("is too repetitive");
        assertThat(problems("abcdabcdabcd1")).doesNotContain("is too repetitive");
    }

    @Test
    void wellKnownPasswordsAreRefusedEvenWithADecorationAtTheEnd() {
        for (String weak : new String[]{"Password123", "password1234!", "Qwerty123!", "iloveyou99", "Welcome2024", "letmein-999",
                "DevLayers123", "1234567890"}) {
            assertThat(policy.problems(weak, "someone", "someone@example.test"))
                    .as(weak).contains("is too common; choose something less guessable");
        }
        assertThat(policy.problems("Tr1cky-Unusual-Phrase", "someone", "someone@example.test"))
                .doesNotContain("is too common; choose something less guessable");
    }

    @Test
    void thePasswordMayNotBeBuiltFromTheUsernameOrTheEmail() {
        assertThat(policy.problems("Ursula-rocks-2026", "ursula", "u@example.test")).contains("must not contain your username");
        assertThat(policy.problems("URSULA-rocks-2026", "ursula", "u@example.test")).contains("must not contain your username");
        assertThat(policy.problems("my-janedoe-pass-9", "jd", "janedoe@example.test"))
                .contains("must not contain the first part of your email address");

        // very short names would block far too many good passwords, so they are not checked
        assertThat(policy.problems("Correct-horse-ada1", "ada", "ada@example.test")).isEmpty();
        assertThat(policy.problems("Correct-horse-42", null, null)).isEmpty();
    }

    @Test
    void everyProblemIsReportedAtOnce() {
        assertThat(policy.problems("password", "password", "password@example.test")).contains(
                "must be at least 10 characters long", "must contain at least one digit",
                "is too common; choose something less guessable", "must not contain your username");
    }
}
