package com.componentlibrary.account;

import com.componentlibrary.dto.request.AccountRequests;
import com.componentlibrary.dto.response.AccountResponses;
import com.componentlibrary.dto.response.PageResponse;
import com.componentlibrary.dto.response.PaginationResponse;
import com.componentlibrary.entity.AccountStatus;
import com.componentlibrary.entity.Role;
import com.componentlibrary.entity.SubmissionStatus;
import com.componentlibrary.entity.User;
import com.componentlibrary.exception.ForbiddenException;
import com.componentlibrary.exception.InvalidRequestException;
import com.componentlibrary.exception.ResourceNotFoundException;
import com.componentlibrary.exception.ValidationFailedException;
import com.componentlibrary.repository.ComponentSubmissionRepository;
import com.componentlibrary.repository.RefreshTokenRepository;
import com.componentlibrary.repository.UserFavoriteRepository;
import com.componentlibrary.repository.UserProfileRepository;
import com.componentlibrary.repository.UserRepository;
import com.componentlibrary.security.AuthUser;
import com.componentlibrary.specification.UserSpecifications;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * User administration. The rules that keep administration safe live here, on the server:
 *  - only ADMIN accounts reach this class (URL rule + @PreAuthorize on the controller);
 *  - nobody can change their own role or status, and an ADMIN account cannot be suspended or demoted through the API;
 *  - a role can be set to USER or MODERATOR only: the API can never create an administrator;
 *  - suspending an account ends all of its sessions at once;
 *  - every change is written to the audit log with who did it.
 */
@Service
public class AdminUserService {

    private static final int DEFAULT_SIZE = 20;
    private static final int MAX_SIZE = 100;

    private final UserRepository users;
    private final UserProfileRepository profiles;
    private final RefreshTokenRepository refreshTokens;
    private final ComponentSubmissionRepository submissions;
    private final UserFavoriteRepository favorites;
    private final AuditLogService audit;
    private final UserMapper mapper;

    public AdminUserService(UserRepository users, UserProfileRepository profiles, RefreshTokenRepository refreshTokens,
                            ComponentSubmissionRepository submissions, UserFavoriteRepository favorites,
                            AuditLogService audit, UserMapper mapper) {
        this.users = users;
        this.profiles = profiles;
        this.refreshTokens = refreshTokens;
        this.submissions = submissions;
        this.favorites = favorites;
        this.audit = audit;
        this.mapper = mapper;
    }

    @Transactional(readOnly = true)
    public PageResponse<AccountResponses.AdminUser> list(String search, String role, String status, Integer page,
                                                         Integer size) {
        int pageNumber = page == null ? 0 : page;
        if (pageNumber < 0 || pageNumber > 100_000) {
            throw new InvalidRequestException("page must be between 0 and 100000");
        }
        int pageSize = size == null ? DEFAULT_SIZE : size;
        if (pageSize < 1) {
            throw new InvalidRequestException("size must be at least 1");
        }
        pageSize = Math.min(pageSize, MAX_SIZE);

        Specification<User> spec = Specification.where(null);
        if (role != null && !role.isBlank()) {
            spec = spec.and(UserSpecifications.hasRole(parseRole(role)));
        }
        if (status != null && !status.isBlank()) {
            spec = spec.and(UserSpecifications.hasStatus(parseStatus(status)));
        }
        String cleanSearch = search == null ? "" : search.trim().replaceAll("\\s+", " ");
        if (cleanSearch.length() > 100) {
            throw new InvalidRequestException("search must be at most 100 characters");
        }
        if (!cleanSearch.isEmpty()) {
            spec = spec.and(UserSpecifications.matchesSearch(cleanSearch));
        }
        Sort order = Sort.by(Sort.Direction.DESC, "createdAt").and(Sort.by(Sort.Direction.DESC, "id"));
        Page<User> result = users.findAll(spec, PageRequest.of(pageNumber, pageSize, order));
        List<AccountResponses.AdminUser> data = result.getContent().stream().map(mapper::adminView).toList();
        return new PageResponse<>(data, new PaginationResponse(result.getNumber(), result.getNumber() + 1,
                result.getSize(), result.getTotalElements(), result.getTotalPages(), result.hasNext(), result.hasPrevious()));
    }

    @Transactional(readOnly = true)
    public AccountResponses.AdminUserDetail detail(Long id) {
        User user = find(id);
        Map<String, Long> byStatus = new LinkedHashMap<>();
        for (SubmissionStatus status : SubmissionStatus.values()) {
            if (status != SubmissionStatus.DRAFT) {
                byStatus.put(status.name(), 0L);
            }
        }
        long total = 0;
        for (ComponentSubmissionRepository.StatusCount row : submissions.countByStatusForOwner(id)) {
            byStatus.merge(row.getName().name(), row.getTotal(), Long::sum);
            total += row.getTotal();
        }
        return new AccountResponses.AdminUserDetail(mapper.adminView(user),
                mapper.profileView(profiles.findByUser_Id(id).orElse(null)),
                refreshTokens.countActiveForUser(id, Instant.now()), total, byStatus, favorites.countByUser_Id(id));
    }

    @Transactional
    public AccountResponses.AdminUser changeStatus(AuthUser actor, Long id, AccountRequests.StatusChange request) {
        if (request == null) {
            throw new ValidationFailedException(List.of("a request body is required"));
        }
        AccountStatus wanted = parseStatusStrict(request.status());
        String reason = reason(request.reason());
        User target = find(id);
        guardTarget(actor, target, "change the status of");
        if (target.getAccountStatus() == wanted) {
            return mapper.adminView(target);
        }
        target.setAccountStatus(wanted);
        if (wanted == AccountStatus.SUSPENDED) {
            // flushes the status change first, then ends every session of the account
            refreshTokens.revokeAllForUser(target.getId(), Instant.now());
        }
        audit.record(actor.id(), wanted == AccountStatus.SUSPENDED ? "USER_SUSPENDED" : "USER_REACTIVATED", "USER",
                String.valueOf(id), reason == null ? null : "reason: " + reason);
        return mapper.adminView(find(id));
    }

    @Transactional
    public AccountResponses.AdminUser changeRole(AuthUser actor, Long id, AccountRequests.RoleChange request) {
        if (request == null) {
            throw new ValidationFailedException(List.of("a request body is required"));
        }
        Role wanted = parseRole(request.role());
        if (wanted == Role.ADMIN) {
            throw new ForbiddenException("Administrator accounts cannot be granted through the API. "
                    + "The first one comes from BOOTSTRAP_ADMIN_EMAIL (see the README).");
        }
        User target = find(id);
        guardTarget(actor, target, "change the role of");
        if (target.getRole() == wanted) {
            return mapper.adminView(target);
        }
        if (wanted == Role.MODERATOR && (!target.isEmailVerified() || target.getAccountStatus() != AccountStatus.ACTIVE)) {
            throw new InvalidRequestException("Only active accounts with a verified email address can become moderators.");
        }
        Role previous = target.getRole();
        target.setRole(wanted);
        audit.record(actor.id(), "USER_ROLE_CHANGED", "USER", String.valueOf(id), previous + " -> " + wanted);
        return mapper.adminView(target);
    }

    private void guardTarget(AuthUser actor, User target, String what) {
        if (target.getId().equals(actor.id())) {
            throw new ForbiddenException("You cannot " + what + " your own account.");
        }
        if (target.getRole() == Role.ADMIN) {
            throw new ForbiddenException("Administrator accounts cannot be changed through the API.");
        }
    }

    private User find(Long id) {
        return users.findById(id).orElseThrow(() -> new ResourceNotFoundException("User not found"));
    }

    private static String reason(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String text = raw.trim();
        if (text.length() > 300) {
            throw new ValidationFailedException(List.of("reason: at most 300 characters"));
        }
        if (text.chars().anyMatch(Character::isISOControl)) {
            throw new ValidationFailedException(List.of("reason: contains control characters"));
        }
        return text;
    }

    private static Role parseRole(String raw) {
        try {
            return Role.valueOf(raw == null ? "" : raw.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw new InvalidRequestException("role must be USER, MODERATOR or ADMIN");
        }
    }

    private static AccountStatus parseStatus(String raw) {
        try {
            return AccountStatus.valueOf(raw.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw new InvalidRequestException("status must be ACTIVE or SUSPENDED");
        }
    }

    private static AccountStatus parseStatusStrict(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new ValidationFailedException(List.of("status: must be ACTIVE or SUSPENDED"));
        }
        return parseStatus(raw);
    }
}
