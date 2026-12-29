package com.componentlibrary.account;

import com.componentlibrary.dto.response.AccountResponses;
import com.componentlibrary.dto.response.AuthResponses;
import com.componentlibrary.entity.User;
import com.componentlibrary.entity.UserProfile;
import com.componentlibrary.repository.UserProfileRepository;
import org.springframework.stereotype.Component;

/** Explicit entity-to-DTO mapping for accounts. The password hash is never mapped anywhere. */
@Component
public class UserMapper {

    private final UserProfileRepository profiles;

    public UserMapper(UserProfileRepository profiles) {
        this.profiles = profiles;
    }

    /** The account as its owner sees it. */
    public AuthResponses.UserView view(User user) {
        UserProfile profile = profiles.findByUser_Id(user.getId()).orElse(null);
        return new AuthResponses.UserView(user.getId(), user.getUsername(), user.getFullName(), user.getEmail(),
                user.getRole(), user.getAccountStatus(), user.isEmailVerified(), user.getCreatedAt(),
                user.getLastLoginAt(), profileView(profile));
    }

    public AuthResponses.ProfileView profileView(UserProfile profile) {
        if (profile == null) {
            return new AuthResponses.ProfileView(null, null, null, null, null);
        }
        return new AuthResponses.ProfileView(profile.getBio(), profile.getAvatarUrl(), profile.getWebsiteUrl(),
                profile.getGithubUrl(), profile.getLinkedinUrl());
    }

    public AccountResponses.AdminUser adminView(User user) {
        return new AccountResponses.AdminUser(user.getId(), user.getUsername(), user.getFullName(), user.getEmail(),
                user.getRole(), user.getAccountStatus(), user.isEmailVerified(), user.getCreatedAt(),
                user.getLastLoginAt());
    }
}
