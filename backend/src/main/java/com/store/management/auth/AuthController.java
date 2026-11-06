package com.store.management.auth;

import com.store.management.security.SecurityUser;
import com.store.management.users.UserRole;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;
import java.util.UUID;

/**
 * Step 7 — session-based authentication for the LAN browser app.
 * Flow for Angular: GET /auth/csrf (gets XSRF-TOKEN cookie) →
 * POST /auth/login (cookie + X-XSRF-TOKEN header) → session cookie only.
 */
@RestController
@RequestMapping("/api/v1/auth")
@Tag(name = "auth", description = "Login, logout, current user, password change")
public class AuthController {

    public record LoginRequest(@NotBlank String username, @NotBlank String password) {}

    public record CurrentUser(UUID id, String username, String displayName, UserRole role) {
        public static CurrentUser from(SecurityUser principal) {
            return new CurrentUser(principal.getUser().getId(), principal.getUsername(),
                    principal.getDisplayName(), principal.getUser().getRole());
        }
    }

    private final AuthenticationManager authenticationManager;
    private final SecurityContextRepository securityContextRepository = new HttpSessionSecurityContextRepository();

    public AuthController(AuthenticationManager authenticationManager) {
        this.authenticationManager = authenticationManager;
    }

    /** Priming endpoint: returns the CSRF contract and Set-Cookie: XSRF-TOKEN. */
    @GetMapping("/csrf")
    public Map<String, String> csrf(HttpServletRequest request) {
        var token = (org.springframework.security.web.csrf.CsrfToken) request
                .getAttribute(org.springframework.security.web.csrf.CsrfToken.class.getName());
        return Map.of(
                "header", token.getHeaderName(),
                "parameterName", token.getParameterName(),
                "token", token.getToken());
    }

    @Operation(summary = "Login with username + password; opens an HTTP session")
    @PostMapping("/login")
    public ResponseEntity<CurrentUser> login(@Valid @RequestBody LoginRequest body,
                                             HttpServletRequest request,
                                             HttpServletResponse response) {
        // Same error response regardless of which factor failed (Step 7).
        Authentication unauthenticated = org.springframework.security.authentication
                .UsernamePasswordAuthenticationToken.unauthenticated(body.username(), body.password());
        Authentication authentication;
        try {
            authentication = authenticationManager.authenticate(unauthenticated);
        } catch (org.springframework.security.core.AuthenticationException ex) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid username or password.");
        }

        SecurityUser principal = (SecurityUser) authentication.getPrincipal();
        if (!principal.isEnabled()) {
            // Do not leak account state pre-auth: same generic message post-check.
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid username or password.");
        }

        // Session fixation defense: rotate the id if a session already exists.
        if (request.getSession(false) != null) {
            request.changeSessionId();
        }
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(authentication);
        SecurityContextHolder.setContext(context);
        securityContextRepository.saveContext(context, request, response);

        return ResponseEntity.ok(CurrentUser.from(principal));
    }

    @Operation(summary = "Logout; invalidates the current session")
    @PostMapping("/logout")
    public ResponseEntity<Void> logout(HttpServletRequest request, HttpServletResponse response) {
        var session = request.getSession(false);
        if (session != null) {
            session.invalidate();
        }
        SecurityContextHolder.clearContext();
        return ResponseEntity.noContent().build();
    }

    @Operation(summary = "Current authenticated user profile")
    @GetMapping("/me")
    public CurrentUser me(@AuthenticationPrincipal SecurityUser principal) {
        return CurrentUser.from(principal);
    }
}
