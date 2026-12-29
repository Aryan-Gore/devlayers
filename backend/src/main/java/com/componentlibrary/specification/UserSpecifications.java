package com.componentlibrary.specification;

import com.componentlibrary.entity.AccountStatus;
import com.componentlibrary.entity.Role;
import com.componentlibrary.entity.User;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.jpa.domain.Specification;

import java.util.ArrayList;
import java.util.List;

/** Admin user search. Everything runs in the database. */
public final class UserSpecifications {

    private UserSpecifications() {
    }

    public static Specification<User> hasRole(Role role) {
        return (root, query, cb) -> cb.equal(root.get("role"), role);
    }

    public static Specification<User> hasStatus(AccountStatus status) {
        return (root, query, cb) -> cb.equal(root.get("accountStatus"), status);
    }

    /** Every whitespace-separated term must appear in the username, email or full name. */
    public static Specification<User> matchesSearch(String search) {
        List<String> terms = ComponentSpecifications.splitTerms(search);
        return (root, query, cb) -> {
            List<Predicate> perTerm = new ArrayList<>();
            for (String term : terms) {
                String pattern = "%" + ComponentSpecifications.escapeLike(term) + "%";
                perTerm.add(cb.or(
                        cb.like(cb.lower(root.get("username")), pattern),
                        cb.like(cb.lower(root.get("email")), pattern),
                        cb.like(cb.lower(root.get("fullName")), pattern)));
            }
            return perTerm.isEmpty() ? cb.conjunction() : cb.and(perTerm.toArray(new Predicate[0]));
        };
    }
}
