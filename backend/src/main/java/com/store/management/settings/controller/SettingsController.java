package com.store.management.settings.controller;

import com.store.management.settings.SettingsService;
import com.store.management.settings.SettingsService.ConfigView;
import com.store.management.settings.SettingsService.SettingsUpdateRequest;
import com.store.management.settings.SettingsService.SettingsView;
import com.store.management.users.User;
import com.store.management.users.UserRepository;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.http.HttpStatus;

/**
 * Store settings API (Step 27): full view/PUT for ADMIN, a safe read-only
 * `/config` for every authenticated user (no secrets by construction).
 */
@RestController
@Tag(name = "settings", description = "Store settings and public configuration")
@SecurityRequirement(name = "sessionCookie")
public class SettingsController {

    private final SettingsService settingsService;
    private final UserRepository userRepository;

    public SettingsController(SettingsService settingsService, UserRepository userRepository) {
        this.settingsService = settingsService;
        this.userRepository = userRepository;
    }

    @Operation(summary = "Store settings (ADMIN only)")
    @GetMapping("/api/v1/settings")
    @PreAuthorize("hasRole('ADMIN')")
    public SettingsView get() {
        return SettingsView.from(settingsService.get());
    }

    @Operation(summary = "Update store settings (ADMIN only, audited)")
    @PutMapping("/api/v1/settings")
    @PreAuthorize("hasRole('ADMIN')")
    public SettingsView update(@Valid @RequestBody SettingsUpdateRequest request) {
        return settingsService.update(request, currentUser());
    }

    @Operation(summary = "Public store configuration (any authenticated user)")
    @GetMapping("/api/v1/config")
    public ConfigView config() {
        return ConfigView.from(settingsService.get());
    }

    private User currentUser() {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        return userRepository.findByUsernameIgnoreCase(username)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
    }
}
