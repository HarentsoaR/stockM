package com.store.management.users.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Administrator-initiated password reset — no current password required
 * (in contrast to the self-service PasswordChangeRequest, which demands the
 * current one and previously broke the admin flow with VALIDATION_FAILED).
 */
public record AdminPasswordResetRequest(
        @NotBlank @Size(min = 10, max = 72) String newPassword) {
}
