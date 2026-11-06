package com.store.management.users.dto;

import com.store.management.users.UserRole;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Size;

public record UserUpdateRequest(
        @Size(min = 0, max = 120) String displayName,
        @Email @Size(max = 255) String email,
        UserRole role,
        Boolean enabled) {
}
