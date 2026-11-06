package com.store.management.users;

import com.store.management.common.exception.BusinessException;
import com.store.management.common.exception.InvalidRequestException;
import com.store.management.common.exception.ResourceNotFoundException;
import com.store.management.users.dto.PasswordChangeRequest;
import com.store.management.users.dto.UserCreateRequest;
import com.store.management.users.dto.UserUpdateRequest;
import com.store.management.users.dto.UserView;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.validation.annotation.Validated;
import jakarta.validation.Valid;

import java.util.List;
import java.util.UUID;

/**
 * Administrator-controlled user management (Steps 6/8/28): last-admin safety,
 * server-side rules only.
 */
@Service
@Validated
public class UserAdminService {

    private static final Logger log = LoggerFactory.getLogger(UserAdminService.class);

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    /** Optional (Steps 26/28 audit); null only in the legacy 2-arg constructor path used by unit tests. */
    private final com.store.management.audit.AuditLogService audit;

    public UserAdminService(UserRepository userRepository, PasswordEncoder passwordEncoder) {
        this(userRepository, passwordEncoder, null);
    }

    @Autowired
    public UserAdminService(UserRepository userRepository, PasswordEncoder passwordEncoder,
                            com.store.management.audit.AuditLogService auditLogService) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.audit = auditLogService;
    }

    /** Records one audit row when the audit service is wired (never blocks the action). */
    private void audit(User actor, String action, UUID entityId, String details) {
        if (audit != null && actor != null) {
            audit.record(actor, action, "USER", entityId, details);
        }
    }

    /** Resolves the acting administrator from the security context, or null. */
    private User currentUser() {
        var auth = org.springframework.security.core.context.SecurityContextHolder
                .getContext().getAuthentication();
        if (auth == null || auth.getName() == null || "anonymousUser".equals(auth.getName())) {
            return null;
        }
        try {
            return userRepository.findByUsernameIgnoreCase(auth.getName()).orElse(null);
        } catch (RuntimeException e) {
            return null;
        }
    }

    @Transactional(readOnly = true)
    public List<UserView> list() {
        return userRepository.findAll().stream().map(UserView::from).toList();
    }

    @Transactional(readOnly = true)
    public UserView get(UUID id) {
        return UserView.from(findUser(id));
    }

    @Transactional
    public UserView create(UserCreateRequest request) {
        if (userRepository.existsByUsernameIgnoreCase(request.username())) {
            throw new BusinessException("USERNAME_ALREADY_USED", "Username '" + request.username() + "' is already used.");
        }
        if (request.email() != null && !request.email().isBlank()
                && userRepository.existsByEmailIgnoreCase(request.email())) {
            throw new BusinessException("EMAIL_ALREADY_USED", "Email '" + request.email() + "' is already used.");
        }
        User user = new User();
        user.setUsername(request.username());
        user.setDisplayName(request.displayName());
        user.setEmail(request.email());
        user.setRole(request.role());
        user.setEnabled(true); // created enabled; explicit PATCH can disable
        user.setPasswordHash(passwordEncoder.encode(request.password()));
        User saved = userRepository.save(user);
        log.info("User '{}' created with role {} by an administrator", saved.getUsername(), saved.getRole());
        audit(currentUser(), "USER_CREATED", saved.getId(),
                "User '" + saved.getUsername() + "' (" + saved.getRole() + ") created");
        return UserView.from(saved);
    }

    @Transactional
    public UserView update(UUID id, UserUpdateRequest request) {
        User user = findUser(id);
        if (request.displayName() != null) {
            user.setDisplayName(request.displayName());
        }
        if (request.email() != null) {
            user.setEmail(request.email().isBlank() ? null : request.email());
        }
        if (request.role() != null && request.role() != user.getRole()) {
            if (user.getRole() == UserRole.ADMIN) {
                ensureAnotherAdminExists(id, "Demote the last administrator");
            }
            user.setRole(request.role());
        }
        if (request.enabled() != null && request.enabled() != user.isEnabled()) {
            if (!request.enabled()) {
                ensureAnotherAdminExists(id, "Disable the last administrator");
            }
            user.setEnabled(request.enabled());
        }
        log.info("User '{}' updated by an administrator", user.getUsername());
        // Flush inside the transaction so the returned view carries fresh
        // updatedAt (otherwise the DTO is built before the audit flush).
        User saved = userRepository.saveAndFlush(user);
        audit(currentUser(), "USER_UPDATED", saved.getId(),
                "User '" + saved.getUsername() + "' updated");
        return UserView.from(saved);
    }

    @Transactional
    public void resetPassword(UUID id, String newPassword) {
        User user = findUser(id);
        user.setPasswordHash(passwordEncoder.encode(newPassword));
        // The victim's sessions still live; enforcing re-login is out of scope
        // until session registry is introduced — documented risk (Step 30).
        log.info("Password of user '{}' reset by an administrator", user.getUsername());
        audit(currentUser(), "PASSWORD_RESET", user.getId(),
                "Password of '" + user.getUsername() + "' reset");
    }

    @Transactional
    public void changeOwnPassword(User actor, PasswordChangeRequest request) {
        // The password check may run on the controller-loaded snapshot, but the
        // write MUST happen on an entity managed inside this transaction —
        // otherwise a detached entity is never dirty-checked and the change
        // silently disappears (204 without persistence).
        User managed = userRepository.findById(actor.getId())
                .orElseThrow(() -> new ResourceNotFoundException("User", actor.getId()));
        if (!passwordEncoder.matches(request.currentPassword(), managed.getPasswordHash())) {
            throw new InvalidRequestException("Current password is incorrect.");
        }
        managed.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        log.info("Password changed by user '{}'", managed.getUsername());
    }

    /** Disabling or demoting the last enabled ADMIN is refused (Step 28). */
    private void ensureAnotherAdminExists(UUID id, String action) {
        boolean hasOtherAdmin = userRepository.existsByRoleAndEnabled(UserRole.ADMIN, true)
                && userRepository.findAll().stream()
                        .anyMatch(u -> u.getRole() == UserRole.ADMIN && u.isEnabled() && !u.getId().equals(id));
        if (!hasOtherAdmin) {
            throw new BusinessException("LAST_ADMIN_PROTECTED",
                    action + " is not possible: this is the last enabled administrator.");
        }
    }

    private User findUser(UUID id) {
        return userRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("User", id));
    }
}
