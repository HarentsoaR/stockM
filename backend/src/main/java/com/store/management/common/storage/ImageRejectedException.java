package com.store.management.common.storage;

import com.store.management.common.exception.ApiException;
import org.springframework.http.HttpStatus;

/** 413/415 — the uploaded image does not respect the storage contract. */
public class ImageRejectedException extends ApiException {

    public ImageRejectedException(String errorCode, HttpStatus status, String message) {
        super(errorCode, status, message);
    }
}
