package com.store.management.users;

import com.store.management.users.dto.AdminPasswordResetRequest;
import com.store.management.users.dto.PasswordChangeRequest;
import com.store.management.users.dto.UserCreateRequest;
import com.store.management.users.dto.UserUpdateRequest;
import com.store.management.users.dto.UserView;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.UUID;

/**
 * Self endpoints (/me) are available to any authenticated user; the admin
 * endpoints are restricted to ADMIN (role enforced server-side, Step 8).
 */
@RestController
@RequestMapping("/api/v1/users")
@Tag(name = "users", description = "User accounts and administration")
@SecurityRequirement(name = "sessionCookie")
public class UserAdminController {

    private final UserAdminService userAdminService;
    private final UserRepository userRepository;

    public UserAdminController(UserAdminService userAdminService, UserRepository userRepository) {
        this.userAdminService = userAdminService;
        this.userRepository = userRepository;
    }

    /* ---------------------------- Self service ---------------------------- */

    /** Current user's own profile. */
    @GetMapping("/me")
    public UserView me() {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        return UserView.from(userRepository.findByUsernameIgnoreCase(username)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED)));
    }

    /** Change own password (requires the current one). */
    @PutMapping("/me/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void changeOwnPassword(@Valid @RequestBody PasswordChangeRequest request) {
        String username = SecurityContextHolder.getContext().getAuthentication().getName();
        User user = userRepository.findByUsernameIgnoreCase(username)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        userAdminService.changeOwnPassword(user, request);
    }

    /* ------------------------- Administration (ADMIN) --------------------- */

    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    public List<UserView> list() {
        return userAdminService.list();
    }

    @GetMapping("/{userId}")
    @PreAuthorize("hasRole('ADMIN')")
    public UserView get(@PathVariable UUID userId) {
        return userAdminService.get(userId);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasRole('ADMIN')")
    public UserView create(@Valid @RequestBody UserCreateRequest request) {
        return userAdminService.create(request);
    }

    @PutMapping("/{userId}")
    @PreAuthorize("hasRole('ADMIN')")
    public UserView update(@PathVariable UUID userId, @Valid @RequestBody UserUpdateRequest request) {
        return userAdminService.update(userId, request);
    }

    /** Administrator resets a user's password (no old password needed). */
    @PatchMapping("/{userId}/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasRole('ADMIN')")
    public void resetPassword(@PathVariable UUID userId,
                              @Valid @RequestBody AdminPasswordResetRequest request) {
        userAdminService.resetPassword(userId, request.newPassword());
    }
}
