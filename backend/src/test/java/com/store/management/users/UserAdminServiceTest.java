package com.store.management.users;

import com.store.management.common.exception.BusinessException;
import com.store.management.common.exception.InvalidRequestException;
import com.store.management.users.dto.UserCreateRequest;
import com.store.management.users.dto.UserUpdateRequest;
import com.store.management.users.dto.UserView;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** Unit tests for user administration rules (Steps 6/8/28). */
@ExtendWith(MockitoExtension.class)
@org.mockito.junit.jupiter.MockitoSettings(strictness = org.mockito.quality.Strictness.LENIENT)
class UserAdminServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private PasswordEncoder passwordEncoder;

    private UserAdminService service;

    private User adminUser;
    private User cashierUser;

    @BeforeEach
    void setUp() {
        service = new UserAdminService(userRepository, passwordEncoder);
        adminUser = buildUser(UserRole.ADMIN);
        cashierUser = buildUser(UserRole.CASHIER);
        // saveAndFlush returns the managed instance in real JPA.
        when(userRepository.saveAndFlush(any(User.class))).thenAnswer(inv -> inv.getArgument(0));
    }

    @Test
    void create_hashesPassword_andPersistsNewUser() {
        when(userRepository.existsByUsernameIgnoreCase("caisse2")).thenReturn(false);
        when(userRepository.existsByEmailIgnoreCase(anyString())).thenReturn(false);
        when(passwordEncoder.encode("motdepasse-solide")).thenReturn("hash");
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        UserView view = service.create(new UserCreateRequest(
                "caisse2", "Caisse 2", "caisse2@store.local", UserRole.CASHIER, "motdepasse-solide"));

        ArgumentCaptor<User> captor = ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(captor.capture());
        assertThat(captor.getValue().getPasswordHash()).isEqualTo("hash");
        assertThat(captor.getValue().isEnabled()).isTrue();
        assertThat(view.username()).isEqualTo("caisse2");
        assertThat(view.role()).isEqualTo(UserRole.CASHIER);
    }

    @Test
    void create_refusesDuplicateUsername() {
        when(userRepository.existsByUsernameIgnoreCase("admin")).thenReturn(true);

        assertThatThrownBy(() -> service.create(new UserCreateRequest(
                "admin", "dup", null, UserRole.CASHIER, "motdepasse-solide")))
                .isInstanceOfSatisfying(BusinessException.class,
                        ex -> assertThat(ex.getErrorCode()).isEqualTo("USERNAME_ALREADY_USED"));
        verify(userRepository, never()).save(any(User.class));
    }

    @Test
    void update_refusesDemotingLastEnabledAdmin() {
        when(userRepository.findById(adminUser.getId())).thenReturn(Optional.of(adminUser));
        when(userRepository.existsByRoleAndEnabled(UserRole.ADMIN, true)).thenReturn(true);
        // only one admin exists (the target) → demotion refused
        when(userRepository.findAll()).thenReturn(List.of(adminUser));

        assertThatThrownBy(() -> service.update(adminUser.getId(),
                new UserUpdateRequest(null, null, UserRole.CASHIER, null)))
                .isInstanceOfSatisfying(BusinessException.class,
                        ex -> assertThat(ex.getErrorCode()).isEqualTo("LAST_ADMIN_PROTECTED"));
    }

    @Test
    void update_allowsDemotingWhenAnotherAdminRemainsEnabled() {
        UUID demotedId = adminUser.getId();
        when(userRepository.findById(demotedId)).thenReturn(Optional.of(adminUser));
        when(userRepository.existsByRoleAndEnabled(UserRole.ADMIN, true)).thenReturn(true);
        when(userRepository.findAll()).thenReturn(List.of(adminUser, buildUser(UserRole.ADMIN)));

        UserView view = service.update(demotedId,
                new UserUpdateRequest(null, null, UserRole.CASHIER, null));

        assertThat(view.role()).isEqualTo(UserRole.CASHIER);
    }

    @Test
    void update_refusesDisablingLastEnabledAdmin() {
        when(userRepository.findById(adminUser.getId())).thenReturn(Optional.of(adminUser));
        when(userRepository.existsByRoleAndEnabled(UserRole.ADMIN, true)).thenReturn(true);
        when(userRepository.findAll()).thenReturn(List.of(adminUser));

        assertThatThrownBy(() -> service.update(adminUser.getId(),
                new UserUpdateRequest(null, null, null, false)))
                .isInstanceOfSatisfying(BusinessException.class,
                        ex -> assertThat(ex.getErrorCode()).isEqualTo("LAST_ADMIN_PROTECTED"));
    }

    @Test
    void changeOwnPassword_verifiesCurrentPassword() {
        when(userRepository.findById(adminUser.getId())).thenReturn(Optional.of(adminUser));
        when(passwordEncoder.matches(eq("current-ok"), anyString())).thenReturn(false);

        var request = new com.store.management.users.dto.PasswordChangeRequest("current-ok", "nouveau-mot-de-passe");
        assertThatThrownBy(() -> service.changeOwnPassword(adminUser, request))
                .isInstanceOf(InvalidRequestException.class)
                .hasMessageContaining("incorrect");
        verify(passwordEncoder, never()).encode(anyString());
    }

    @Test
    void changeOwnPassword_encodesNewPasswordWhenCurrentIsCorrect() {
        User user = buildUser(UserRole.CASHIER);
        // The service re-loads the user INSIDE the transaction (detached fix).
        when(userRepository.findById(user.getId())).thenReturn(Optional.of(user));
        when(passwordEncoder.matches(eq("current-ok"), anyString())).thenReturn(true);
        when(passwordEncoder.encode("nouveau-mot-de-passe")).thenReturn("new-hash");

        service.changeOwnPassword(user,
                new com.store.management.users.dto.PasswordChangeRequest("current-ok", "nouveau-mot-de-passe"));

        assertThat(user.getPasswordHash()).isEqualTo("new-hash");
        verify(userRepository).findById(user.getId());
    }

    private User buildUser(UserRole role) {
        User user = new User();
        user.setId(UUID.randomUUID());
        user.setUsername(role.name().toLowerCase() + "-user");
        user.setRole(role);
        user.setEnabled(true);
        user.setPasswordHash("hash-" + role);
        return user;
    }
}
