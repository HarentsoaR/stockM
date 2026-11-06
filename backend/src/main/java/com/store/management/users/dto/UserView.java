package com.store.management.users.dto;

import com.store.management.users.UserRole;
import com.store.management.users.User;
import java.time.Instant;
import java.util.UUID;

/** Admin view of a user — never exposes password hashes. */
public record UserView(UUID id, String username, String displayName, String email,
                       UserRole role, boolean enabled, Instant createdAt, Instant updatedAt) {

    public static UserView from(User user) {
        return new UserView(user.getId(), user.getUsername(), user.getDisplayName(), user.getEmail(),
                user.getRole(), user.isEnabled(), user.getCreatedAt(), user.getUpdatedAt());
    }
}
