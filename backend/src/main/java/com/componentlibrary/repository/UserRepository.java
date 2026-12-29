package com.componentlibrary.repository;

import com.componentlibrary.entity.AccountStatus;
import com.componentlibrary.entity.Role;
import com.componentlibrary.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long>, JpaSpecificationExecutor<User> {

    /** Emails and usernames are stored lower-case; callers normalize before looking up. */
    Optional<User> findByEmail(String email);

    Optional<User> findByUsername(String username);

    boolean existsByEmail(String email);

    boolean existsByUsername(String username);

    long countByRole(Role role);

    long countByAccountStatus(AccountStatus status);

    long countByEmailVerifiedTrue();

    long countByRoleAndAccountStatus(Role role, AccountStatus status);

    long countByLastLoginAtAfter(java.time.Instant since);
}
