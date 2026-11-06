package com.store.management.common.exception;

import org.springframework.http.HttpStatus;

/**
 * 400 — invalid request payload (business-level validation outside
 * Bean Validation annotations).
 */
public class InvalidRequestException extends ApiException {

    public InvalidRequestException(String message) {
        super("VALIDATION_FAILED", HttpStatus.BAD_REQUEST, message);
    }
}
