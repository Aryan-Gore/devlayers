package com.componentlibrary.dto.response;

import com.componentlibrary.entity.AccountStatus;
import com.componentlibrary.entity.Role;

import java.time.Instant;
import java.util.List;
import java.util.Map;

/** Responses of the profile, dashboard and administration endpoints. Entities are never serialized directly. */
public final class AccountResponses {

    private AccountResponses() {
    }

    /** What anybody may see about a contributor. No email, no role, no status, no id. */
    public record PublicProfile(String username, String fullName, String bio, String avatarUrl, String websiteUrl,
                                String githubUrl, String linkedinUrl, Instant memberSince, long contributions,
                                List<PublicContribution> components) {
    }

    public record PublicContribution(String slug, String name, String category, Instant publishedAt) {
    }

    /** Counts for the user dashboard. `pending` = waiting for a moderator or for the contributor's changes. */
    public record DashboardOverview(long total, long published, long pending, long rejected, long changesRequested,
                                    long favorites, Map<String, Long> byStatus) {
    }

    /** A contributor's own submission in a list. `feedback` is only what a moderator wrote for the contributor. */
    public record MySubmission(String id, String name, String slug, String category, String status, boolean update,
                               boolean legacy, String feedback, boolean canEdit, boolean canResubmit,
                               Instant submittedAt, Instant updatedAt, Instant reviewedAt, String publishedSlug) {
    }

    public record FavoriteIds(List<String> ids) {
    }

    /** One row in the administrator's user list. */
    public record AdminUser(Long id, String username, String fullName, String email, Role role, AccountStatus status,
                            boolean emailVerified, Instant createdAt, Instant lastLoginAt) {
    }

    public record AdminUserDetail(AdminUser user, AuthResponses.ProfileView profile, long activeSessions,
                                  long submissions, Map<String, Long> submissionsByStatus, long favorites) {
    }

    public record AuditEntry(Long id, Instant createdAt, Long actorId, String actor, String action, String entityType,
                             String entityId, String details) {
    }

    public record UserStats(long total, long verified, long active, long suspended, long activeLast30Days,
                            Map<String, Long> byRole) {
    }

    public record AdminStatistics(UserStats users, long submissions, Map<String, Long> submissionsByStatus,
                                  long pendingQueue, long publishedComponents, List<AuditEntry> recentActivity) {
    }

    public record AdminCategory(Long id, String name, String slug, String description, boolean enabled,
                                long components, long submissions, Instant createdAt) {
    }
}
