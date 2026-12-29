package com.componentlibrary.specification;

import com.componentlibrary.entity.AuditLog;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.jpa.domain.Specification;

import java.util.ArrayList;
import java.util.List;

/** Audit log search: filters by action, entity type and actor, plus free text over action, entity id and details. */
public final class AuditLogSpecifications {

    private AuditLogSpecifications() {
    }

    public static Specification<AuditLog> hasAction(String action) {
        return (root, query, cb) -> cb.equal(root.get("action"), action);
    }

    public static Specification<AuditLog> hasEntityType(String entityType) {
        return (root, query, cb) -> cb.equal(root.get("entityType"), entityType);
    }

    public static Specification<AuditLog> byActor(Long actorUserId) {
        return (root, query, cb) -> cb.equal(root.get("actorUserId"), actorUserId);
    }

    public static Specification<AuditLog> matchesSearch(String search) {
        List<String> terms = ComponentSpecifications.splitTerms(search);
        return (root, query, cb) -> {
            List<Predicate> perTerm = new ArrayList<>();
            for (String term : terms) {
                String pattern = "%" + ComponentSpecifications.escapeLike(term) + "%";
                perTerm.add(cb.or(
                        cb.like(cb.lower(root.get("action")), pattern),
                        cb.like(cb.lower(root.get("entityId")), pattern),
                        cb.like(cb.lower(root.get("details")), pattern)));
            }
            return perTerm.isEmpty() ? cb.conjunction() : cb.and(perTerm.toArray(new Predicate[0]));
        };
    }
}
