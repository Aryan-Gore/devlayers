package com.componentlibrary;

import com.componentlibrary.account.AdminBootstrap;
import com.componentlibrary.entity.AccountStatus;
import com.componentlibrary.entity.AuditLog;
import com.componentlibrary.entity.Role;
import com.componentlibrary.entity.User;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * The first administrator: nobody can register as one, and the only way in is BOOTSTRAP_ADMIN_EMAIL naming an address
 * whose owner has registered and verified it. The configured value is deliberately mixed-case: it is normalized.
 */
@SpringBootTest(properties = "app.auth.bootstrap-admin-email=First@Example.Test")
class AdminBootstrapTest extends AccountTestSupport {

    @Autowired AdminBootstrap bootstrap;

    @Test
    void promotesTheConfiguredVerifiedAccountExactlyOnce() {
        User first = member("first");

        assertThat(bootstrap.promoteIfEligible()).isTrue();

        assertThat(reload(first).getRole()).isEqualTo(Role.ADMIN);
        List<AuditLog> entries = audits("ADMIN_BOOTSTRAPPED");
        assertThat(entries).hasSize(1);
        assertThat(entries.get(0).getActorUserId()).isNull();   // nobody did it: the configuration did
        assertThat(entries.get(0).getEntityId()).isEqualTo(String.valueOf(first.getId()));
        assertThat(bootstrap.promoteIfEligible()).isFalse();   // an administrator exists now: the variable does nothing
        assertThat(audits("ADMIN_BOOTSTRAPPED")).hasSize(1);
    }

    @Test
    void waitsUntilTheAddressIsVerified() {
        User first = createUser("first", Role.USER, false);

        assertThat(bootstrap.promoteIfEligible()).isFalse();
        assertThat(reload(first).getRole()).isEqualTo(Role.USER);

        User verified = reload(first);
        verified.setEmailVerified(true);
        users.saveAndFlush(verified);
        assertThat(bootstrap.promoteIfEligible()).isTrue();
        assertThat(reload(first).getRole()).isEqualTo(Role.ADMIN);
    }

    @Test
    void doesNothingForASuspendedAccount() {
        User first = createUser("first", Role.USER, true, AccountStatus.SUSPENDED);

        assertThat(bootstrap.promoteIfEligible()).isFalse();
        assertThat(reload(first).getRole()).isEqualTo(Role.USER);
    }

    @Test
    void doesNothingWhenNobodyHasRegisteredWithThatAddressYet() {
        member("someone-else");

        assertThat(bootstrap.promoteIfEligible()).isFalse();
        assertThat(users.countByRole(Role.ADMIN)).isZero();
    }

    @Test
    void doesNothingWhenAnAdministratorAlreadyExists() {
        administrator("boss");
        User first = member("first");

        assertThat(bootstrap.promoteIfEligible()).isFalse();
        assertThat(reload(first).getRole()).isEqualTo(Role.USER);
        assertThat(users.countByRole(Role.ADMIN)).isEqualTo(1);
    }

    @Test
    void registeringNeverMakesAnAdministratorButVerifyingTheConfiguredAddressDoes() throws Exception {
        mvc.perform(post(AUTH + "/register").contentType("application/json").content(json.writeValueAsString(Map.of(
                "fullName", "First Person", "username", "first", "email", "first@example.test",
                "password", PASSWORD, "confirmPassword", PASSWORD, "acceptTerms", true, "role", "ADMIN"))))
                .andExpect(status().isCreated());
        User registered = users.findByUsername("first").orElseThrow();
        assertThat(registered.getRole()).isEqualTo(Role.USER);   // not even the right address helps before it is proven

        String token = tokenIn(lastMailTo("first@example.test"));
        mvc.perform(post(AUTH + "/verify-email").contentType("application/json")
                .content(json.writeValueAsString(Map.of("token", token)))).andExpect(status().isOk());

        assertThat(reload(registered).getRole()).isEqualTo(Role.ADMIN);
        assertThat(audits("ADMIN_BOOTSTRAPPED")).hasSize(1);
    }

    @Test
    void anotherPersonVerifyingAnotherAddressIsNeverPromoted() throws Exception {
        mvc.perform(post(AUTH + "/register").contentType("application/json").content(json.writeValueAsString(Map.of(
                "fullName", "Second Person", "username", "second", "email", "second@example.test",
                "password", PASSWORD, "confirmPassword", PASSWORD, "acceptTerms", true)))).andExpect(status().isCreated());
        String token = tokenIn(lastMailTo("second@example.test"));
        mvc.perform(post(AUTH + "/verify-email").contentType("application/json")
                .content(json.writeValueAsString(Map.of("token", token)))).andExpect(status().isOk());

        assertThat(users.findByUsername("second").orElseThrow().getRole()).isEqualTo(Role.USER);
        assertThat(audits("ADMIN_BOOTSTRAPPED")).isEmpty();
    }
}
