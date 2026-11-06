package com.store.management.users.dto;

import com.store.management.users.UserRole;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** ADMIN creates a new account; the member sets their own password on first login (reset flow). */
public record UserCreateRequest(
        @NotBlank @Size(min = 3, max = 100) String username,
        @Size(min = 0, max = 120) String displayName,
        @Email @Size(max = 255) String email,
        @jakarta.validation.constraints.NotNull UserRole role,
        @NotBlank @Size(min = 10, max = 72) String password) {
}
