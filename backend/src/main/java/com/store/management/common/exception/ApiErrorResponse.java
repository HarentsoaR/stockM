package com.store.management.common.exception;

import java.util.List;

/**
 * Standard error payload for every error response (Step 4 contract).
 *
 * <pre>
 * {
 *   "timestamp": "2026-11-05T10:15:30Z",
 *   "httpStatus": 409,
 *   "errorCode": "BUSINESS_RULE_VIOLATION",
 *   "message": "Reference TSHIRT-NOIR-M is already used by an active variant",
 *   "path": "/api/v1/products/…/variants",
 *   "fieldErrors": [{"field": "reference", "message": "already used"}]
 * }
 * </pre>
 */
public record ApiErrorResponse(
        java.time.Instant timestamp,
        int httpStatus,
        String errorCode,
        String message,
        String path,
        List<FieldViolation> fieldErrors) {

    public record FieldViolation(String field, String message) {}
}
