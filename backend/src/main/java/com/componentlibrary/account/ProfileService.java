package com.componentlibrary.account;

import com.componentlibrary.dto.request.AccountRequests;
import com.componentlibrary.dto.response.AccountResponses;
import com.componentlibrary.dto.response.AuthResponses;
import com.componentlibrary.entity.AccountStatus;
import com.componentlibrary.entity.ComponentSubmission;
import com.componentlibrary.entity.SubmissionStatus;
import com.componentlibrary.entity.User;
import com.componentlibrary.entity.UserProfile;
import com.componentlibrary.exception.ResourceNotFoundException;
import com.componentlibrary.exception.UnauthorizedException;
import com.componentlibrary.repository.ComponentSubmissionRepository;
import com.componentlibrary.repository.UserProfileRepository;
import com.componentlibrary.repository.UserRepository;
import com.componentlibrary.security.AuthUser;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * Own profile (read / edit) and the public profile. A user can change only what AccountRequests.ProfileUpdate
 * contains: never the role, the status, the email address or the username. The public profile returns only
 * information meant to be public.
 */
@Service
public class ProfileService {

    private static final int PUBLIC_COMPONENTS = 12;

    private final UserRepository users;
    private final UserProfileRepository profiles;
    private final ComponentSubmissionRepository submissions;
    private final AccountValidator validator;
    private final UserMapper mapper;

    public ProfileService(UserRepository users, UserProfileRepository profiles, ComponentSubmissionRepository submissions,
                          AccountValidator validator, UserMapper mapper) {
        this.users = users;
        this.profiles = profiles;
        this.submissions = submissions;
        this.validator = validator;
        this.mapper = mapper;
    }

    @Transactional(readOnly = true)
    public AuthResponses.UserView current(AuthUser principal) {
        return mapper.view(load(principal));
    }

    @Transactional
    public AuthResponses.UserView update(AuthUser principal, AccountRequests.ProfileUpdate request) {
        AccountValidator.CleanProfile clean = validator.validateProfile(request);
        User user = load(principal);
        user.setFullName(clean.fullName());
        UserProfile profile = profiles.findByUser_Id(user.getId()).orElseGet(() -> profiles.save(new UserProfile(user)));
        profile.setBio(clean.bio());
        profile.setAvatarUrl(clean.avatarUrl());
        profile.setWebsiteUrl(clean.websiteUrl());
        profile.setGithubUrl(clean.githubUrl());
        profile.setLinkedinUrl(clean.linkedinUrl());
        profiles.saveAndFlush(profile);
        return mapper.view(user);
    }

    /** Only active, email-verified accounts have a public page; anything else looks like an unknown username. */
    @Transactional(readOnly = true)
    public AccountResponses.PublicProfile publicProfile(String username) {
        String name = AccountValidator.normalizeUsername(username);
        if (!AccountValidator.USERNAME.matcher(name).matches()) {
            throw new ResourceNotFoundException("User not found");
        }
        User user = users.findByUsername(name)
                .filter(found -> found.getAccountStatus() == AccountStatus.ACTIVE && found.isEmailVerified())
                .orElseThrow(() -> new ResourceNotFoundException("User not found"));
        UserProfile profile = profiles.findByUser_Id(user.getId()).orElse(null);
        List<AccountResponses.PublicContribution> components = submissions
                .findPublishedByOwner(user.getId(), PageRequest.of(0, PUBLIC_COMPONENTS)).stream()
                .map(ProfileService::contribution).toList();
        long published = submissions.countByOwner_IdAndStatus(user.getId(), SubmissionStatus.PUBLISHED);
        return new AccountResponses.PublicProfile(user.getUsername(), user.getFullName(),
                profile == null ? null : profile.getBio(), profile == null ? null : profile.getAvatarUrl(),
                profile == null ? null : profile.getWebsiteUrl(), profile == null ? null : profile.getGithubUrl(),
                profile == null ? null : profile.getLinkedinUrl(), user.getCreatedAt(), published, components);
    }

    private static AccountResponses.PublicContribution contribution(ComponentSubmission s) {
        return new AccountResponses.PublicContribution(s.getPublishedComponent().getSlug(),
                s.getPublishedComponent().getName(), s.getPublishedComponent().getCategory().getName(),
                s.getPublishedAt());
    }

    private User load(AuthUser principal) {
        return users.findById(principal.id()).orElseThrow(() -> new UnauthorizedException("Your session has expired."));
    }
}
