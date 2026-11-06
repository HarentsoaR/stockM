package com.store.management.security;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.time.Instant;

/**
 * JSON responses instead of HTML for authentication/authorization failures
 * (Step 4 contract). The 401 message intentionally never reveals whether the
 * username or the password was wrong (Step 7 requirement).
 */
@Component
public class JsonAuthHandlers {

    private static void write(HttpServletRequest request, HttpServletResponse response,
                              int status, String errorCode, String message) throws IOException {
        response.setStatus(status);
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.getWriter().write(
                """
                {"timestamp":"%s","httpStatus":%d,"errorCode":"%s","message":"%s","path":"%s","fieldErrors":[]}"""
                        .formatted(Instant.now(), status, errorCode, message,
                                request.getRequestURI().replace("\"", "'")));
    }

    @Component("jsonAuthenticationEntryPoint")
    public static class JsonAuthenticationEntryPoint implements AuthenticationEntryPoint {
        @Override
        public void commence(HttpServletRequest request, HttpServletResponse response,
                             AuthenticationException authException) throws IOException {
            write(request, response, HttpStatus.UNAUTHORIZED.value(), "UNAUTHENTICATED",
                    "Authentication is required.");
        }
    }

    @Component("jsonAccessDeniedHandler")
    public static class JsonAccessDeniedHandler implements AccessDeniedHandler {
        @Override
        public void handle(HttpServletRequest request, HttpServletResponse response,
                           org.springframework.security.access.AccessDeniedException accessDeniedException)
                throws IOException {
            write(request, response, HttpStatus.FORBIDDEN.value(), "ACCESS_DENIED",
                    "You do not have permission to perform this operation.");
        }
    }
}
