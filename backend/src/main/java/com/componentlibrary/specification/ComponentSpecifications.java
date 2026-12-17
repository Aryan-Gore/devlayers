package com.componentlibrary.specification;

import com.componentlibrary.entity.Component;
import com.componentlibrary.entity.ComponentFramework;
import com.componentlibrary.entity.ComponentStatus;
import com.componentlibrary.entity.ComponentTag;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.Join;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;
import org.springframework.data.jpa.domain.Specification;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Optional filters that are combined with AND and executed by the database
 * (so pagination, counting and sorting never happen in memory).
 *
 * Search terms are AND-ed; each term may match the name, description, category,
 * a tag or a framework (the aliases js / jsx / reactjs are understood).
 */
public final class ComponentSpecifications {

    private static final Map<String, String> FRAMEWORK_ALIASES = Map.of(
            "js", "javascript",
            "jsx", "react",
            "reactjs", "react");

    private ComponentSpecifications() {
    }

    public static Specification<Component> hasStatus(ComponentStatus status) {
        return (root, query, cb) -> cb.equal(root.get("status"), status);
    }

    public static Specification<Component> inCategory(String category) {
        return (root, query, cb) -> {
            Join<Object, Object> join = root.join("category");
            return cb.or(
                    cb.equal(cb.lower(join.get("name")), category.toLowerCase(Locale.ROOT)),
                    cb.equal(cb.lower(join.get("slug")), category.toLowerCase(Locale.ROOT)));
        };
    }

    public static Specification<Component> isFeatured(boolean featured) {
        return (root, query, cb) -> cb.equal(root.get("featured"), featured);
    }

    public static Specification<Component> hasExternalIds(Collection<String> ids) {
        return (root, query, cb) -> root.get("externalId").in(ids);
    }

    /** The component supports this framework (call once per framework to require all of them). */
    public static Specification<Component> hasFramework(String framework) {
        return (root, query, cb) -> cb.exists(frameworkSubquery(root, query, cb, framework.toLowerCase(Locale.ROOT)));
    }

    /** The component carries this tag (call once per tag to require all of them). */
    public static Specification<Component> hasTag(String tag) {
        return (root, query, cb) -> {
            Subquery<Long> sub = query.subquery(Long.class);
            Root<ComponentTag> t = sub.from(ComponentTag.class);
            sub.select(t.get("id")).where(
                    cb.equal(t.get("component").get("id"), root.get("id")),
                    cb.equal(cb.lower(t.get("tag")), tag.toLowerCase(Locale.ROOT)));
            return cb.exists(sub);
        };
    }

    /** Whitespace-separated terms; every term must match somewhere. */
    public static Specification<Component> matchesSearch(String search) {
        List<String> terms = splitTerms(search);
        return (root, query, cb) -> {
            if (terms.isEmpty()) {
                return cb.conjunction();
            }
            Join<Object, Object> category = root.join("category");
            List<Predicate> perTerm = new ArrayList<>();
            for (String term : terms) {
                String pattern = "%" + escapeLike(term) + "%";
                Subquery<Long> tagSub = query.subquery(Long.class);
                Root<ComponentTag> t = tagSub.from(ComponentTag.class);
                tagSub.select(t.get("id")).where(
                        cb.equal(t.get("component").get("id"), root.get("id")),
                        cb.like(cb.lower(t.get("tag")), pattern));

                Subquery<Long> fwSub = query.subquery(Long.class);
                Root<ComponentFramework> f = fwSub.from(ComponentFramework.class);
                fwSub.select(f.get("id")).where(
                        cb.equal(f.get("component").get("id"), root.get("id")),
                        cb.like(cb.lower(f.get("framework")), pattern));

                List<Predicate> options = new ArrayList<>();
                options.add(cb.like(cb.lower(root.get("name")), pattern));
                options.add(cb.like(cb.lower(root.get("description")), pattern));
                options.add(cb.like(cb.lower(category.get("name")), pattern));
                options.add(cb.exists(tagSub));
                options.add(cb.exists(fwSub));
                String alias = FRAMEWORK_ALIASES.get(term);
                if (alias != null) {
                    options.add(cb.exists(frameworkSubquery(root, query, cb, alias)));
                }
                perTerm.add(cb.or(options.toArray(new Predicate[0])));
            }
            return cb.and(perTerm.toArray(new Predicate[0]));
        };
    }

    private static Subquery<Long> frameworkSubquery(Root<Component> root,
                                                    jakarta.persistence.criteria.CriteriaQuery<?> query,
                                                    CriteriaBuilder cb,
                                                    String lowerFramework) {
        Subquery<Long> sub = query.subquery(Long.class);
        Root<ComponentFramework> f = sub.from(ComponentFramework.class);
        sub.select(f.get("id")).where(
                cb.equal(f.get("component").get("id"), root.get("id")),
                cb.equal(cb.lower(f.get("framework")), lowerFramework));
        return sub;
    }

    static List<String> splitTerms(String search) {
        List<String> terms = new ArrayList<>();
        if (search == null) {
            return terms;
        }
        for (String part : search.trim().toLowerCase(Locale.ROOT).split("\\s+")) {
            if (!part.isEmpty()) {
                terms.add(part);
            }
        }
        return terms;
    }

    /** Makes %, _ and \ literal inside a LIKE pattern (backslash is the default escape in MySQL and H2). */
    static String escapeLike(String value) {
        return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }
}
