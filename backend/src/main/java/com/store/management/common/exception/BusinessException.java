package com.store.management.common.exception;

import org.springframework.http.HttpStatus;

/** 409 — a business rule was violated (uniqueness, state transition, ...). */
public class BusinessException extends ApiException {

    public BusinessException(String message) {
        super("BUSINESS_RULE_VIOLATION", HttpStatus.CONFLICT, message);
    }

    public BusinessException(String errorCode, String message) {
        super(errorCode, HttpStatus.CONFLICT, message);
    }
}
