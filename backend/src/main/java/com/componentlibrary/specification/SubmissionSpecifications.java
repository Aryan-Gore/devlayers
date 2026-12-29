package com.componentlibrary.specification;

import com.componentlibrary.entity.ComponentSubmission;
import com.componentlibrary.entity.SubmissionStatus;
import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.jpa.domain.Specification;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Moderation queue filters. Everything runs in the database (no filtering in memory). */
public final class SubmissionSpecifications {

    private SubmissionSpecifications() {
    }

    public static Specification<ComponentSubmission> hasStatus(SubmissionStatus status) {
        return (root, query, cb) -> cb.equal(root.get("status"), status);
    }

    public static Specification<ComponentSubmission> hasStatusIn(java.util.Collection<SubmissionStatus> statuses) {
        return (root, query, cb) -> root.get("status").in(statuses);
    }

    /** Only the submissions of one account (a contributor's own dashboard). */
    public static Specification<ComponentSubmission> ownedBy(Long userId) {
        return (root, query, cb) -> cb.equal(root.get("owner").get("id"), userId);
    }

    /** Matches the category by name or slug, ignoring case. */
    public static Specification<ComponentSubmission> inCategory(String category) {
        String value = category.toLowerCase(Locale.ROOT);
        return (root, query, cb) -> {
            Join<Object, Object> join = root.join("category");
            return cb.or(cb.equal(cb.lower(join.get("name")), value), cb.equal(cb.lower(join.get("slug")), value));
        };
    }

    /** Every whitespace-separated term must appear in the name, slug, author or description. */
    public static Specification<ComponentSubmission> matchesSearch(String search) {
        List<String> terms = ComponentSpecifications.splitTerms(search);
        return (root, query, cb) -> {
            List<Predicate> perTerm = new ArrayList<>();
            for (String term : terms) {
                String pattern = "%" + ComponentSpecifications.escapeLike(term) + "%";
                perTerm.add(cb.or(
                        cb.like(cb.lower(root.get("name")), pattern),
                        cb.like(cb.lower(root.get("slug")), pattern),
                        cb.like(cb.lower(root.get("authorName")), pattern),
                        cb.like(cb.lower(root.get("description")), pattern)));
            }
            return perTerm.isEmpty() ? cb.conjunction() : cb.and(perTerm.toArray(new Predicate[0]));
        };
    }
}
