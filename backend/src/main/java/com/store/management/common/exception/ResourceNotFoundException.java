package com.store.management.common.exception;

import org.springframework.http.HttpStatus;

/** 404 — record never found in the requested context. */
public class ResourceNotFoundException extends ApiException {

    public ResourceNotFoundException(String resource, Object identifier) {
        super("RESOURCE_NOT_FOUND", HttpStatus.NOT_FOUND,
                resource + " not found with identifier '" + identifier + "'");
    }
}
