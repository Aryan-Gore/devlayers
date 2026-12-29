package com.componentlibrary.account;

import com.componentlibrary.dto.response.AccountResponses;
import com.componentlibrary.dto.response.PageResponse;
import com.componentlibrary.dto.response.PaginationResponse;
import com.componentlibrary.entity.AccountStatus;
import com.componentlibrary.entity.AuditLog;
import com.componentlibrary.entity.ComponentStatus;
import com.componentlibrary.entity.Role;
import com.componentlibrary.entity.SubmissionStatus;
import com.componentlibrary.entity.User;
import com.componentlibrary.exception.InvalidRequestException;
import com.componentlibrary.repository.AuditLogRepository;
import com.componentlibrary.repository.ComponentRepository;
import com.componentlibrary.repository.ComponentSubmissionRepository;
import com.componentlibrary.repository.UserRepository;
import com.componentlibrary.specification.AuditLogSpecifications;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Platform overview and the searchable audit log for administrators. */
@Service
@Transactional(readOnly = true)
public class AdminStatsService {

    private static final int DEFAULT_SIZE = 25;
    private static final int MAX_SIZE = 100;

    private final UserRepository users;
    private final ComponentSubmissionRepository submissions;
    private final ComponentRepository components;
    private final AuditLogRepository auditLogs;

    public AdminStatsService(UserRepository users, ComponentSubmissionRepository submissions,
                             ComponentRepository components, AuditLogRepository auditLogs) {
        this.users = users;
        this.submissions = submissions;
        this.components = components;
        this.auditLogs = auditLogs;
    }

    public AccountResponses.AdminStatistics statistics() {
        Map<String, Long> byRole = new LinkedHashMap<>();
        for (Role role : Role.values()) {
            byRole.put(role.name(), users.countByRole(role));
        }
        AccountResponses.UserStats userStats = new AccountResponses.UserStats(users.count(),
                users.countByEmailVerifiedTrue(), users.countByAccountStatus(AccountStatus.ACTIVE),
                users.countByAccountStatus(AccountStatus.SUSPENDED),
                users.countByLastLoginAtAfter(Instant.now().minus(Duration.ofDays(30))), byRole);

        Map<String, Long> byStatus = new LinkedHashMap<>();
        for (SubmissionStatus status : SubmissionStatus.values()) {
            if (status != SubmissionStatus.DRAFT) {
                byStatus.put(status.name(), 0L);
            }
        }
        long total = 0;
        for (ComponentSubmissionRepository.StatusCount row : submissions.countByStatus()) {
            byStatus.merge(row.getName().name(), row.getTotal(), Long::sum);
            total += row.getTotal();
        }
        long queue = byStatus.get("PENDING") + byStatus.get("UNDER_REVIEW");
        long published = components.countByStatus(ComponentStatus.PUBLISHED);
        List<AuditLog> recent = auditLogs.findTop10ByOrderByIdDesc();
        return new AccountResponses.AdminStatistics(userStats, total, byStatus, queue, published, entries(recent));
    }

    /** All filters are optional; `search` looks in the action, the entity id and the details. */
    public PageResponse<AccountResponses.AuditEntry> auditLog(String action, String entityType, Long actorId,
                                                              String search, Integer page, Integer size) {
        int pageNumber = page == null ? 0 : page;
        if (pageNumber < 0 || pageNumber > 100_000) {
            throw new InvalidRequestException("page must be between 0 and 100000");
        }
        int pageSize = size == null ? DEFAULT_SIZE : size;
        if (pageSize < 1) {
            throw new InvalidRequestException("size must be at least 1");
        }
        pageSize = Math.min(pageSize, MAX_SIZE);

        Specification<AuditLog> spec = Specification.where(null);
        if (action != null && !action.isBlank()) {
            spec = spec.and(AuditLogSpecifications.hasAction(action.trim().toUpperCase(java.util.Locale.ROOT)));
        }
        if (entityType != null && !entityType.isBlank()) {
            spec = spec.and(AuditLogSpecifications.hasEntityType(entityType.trim().toUpperCase(java.util.Locale.ROOT)));
        }
        if (actorId != null) {
            spec = spec.and(AuditLogSpecifications.byActor(actorId));
        }
        String cleanSearch = search == null ? "" : search.trim().replaceAll("\\s+", " ");
        if (cleanSearch.length() > 100) {
            throw new InvalidRequestException("search must be at most 100 characters");
        }
        if (!cleanSearch.isEmpty()) {
            spec = spec.and(AuditLogSpecifications.matchesSearch(cleanSearch));
        }
        Page<AuditLog> result = auditLogs.findAll(spec, PageRequest.of(pageNumber, pageSize, Sort.by(Sort.Direction.DESC, "id")));
        return new PageResponse<>(entries(result.getContent()), new PaginationResponse(result.getNumber(),
                result.getNumber() + 1, result.getSize(), result.getTotalElements(), result.getTotalPages(),
                result.hasNext(), result.hasPrevious()));
    }

    /** Adds the actor's username (one batched lookup). Entries never contain secrets: see AuditLogService. */
    private List<AccountResponses.AuditEntry> entries(List<AuditLog> logs) {
        Set<Long> actorIds = new HashSet<>();
        for (AuditLog entry : logs) {
            if (entry.getActorUserId() != null) {
                actorIds.add(entry.getActorUserId());
            }
        }
        Map<Long, String> names = new HashMap<>();
        if (!actorIds.isEmpty()) {
            for (User user : users.findAllById(actorIds)) {
                names.put(user.getId(), user.getUsername());
            }
        }
        return logs.stream().map(entry -> new AccountResponses.AuditEntry(entry.getId(), entry.getCreatedAt(),
                entry.getActorUserId(), entry.getActorUserId() == null ? null : names.get(entry.getActorUserId()),
                entry.getAction(), entry.getEntityType(), entry.getEntityId(), entry.getDetails())).toList();
    }
}
