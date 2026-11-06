import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it, vi } from 'vitest';
import { parseApiError } from './api-error';
import { getErrorMessage } from './error-messages';

describe('getErrorMessage', () => {
  it('translates the business error codes the shop staff actually sees', () => {
    const res = parseApiError(new HttpErrorResponse({
      status: 409,
      url: '/x',
      error: { errorCode: 'STOCK_CHANGED_WHILE_CHECKOUT', httpStatus: 409, timestamp: 'x', path: '/x', fieldErrors: [], message: 'stock changed' },
    }));
    expect(getErrorMessage(res)).toContain('stock');
    expect(getErrorMessage(res)).not.toBe('stock changed');
  });

  it('keeps the 401-auth-failure wording', () => {
    const res = parseApiError(new HttpErrorResponse({ status: 401, url: '/x', error: { errorCode: 'AUTH_FAILED', message: "Invalid username or password." } }));
    expect(getErrorMessage(res)).toContain('mot de passe');
  });

  it('falls back to the raw message for unknown codes', () => {
    const res = parseApiError(new HttpErrorResponse({ status: 500, url: '/x', error: { errorCode: 'MYSTERY_CODE', message: 'weird text' } }));
    expect(getErrorMessage(res)).toBe('weird text');
  });

  it('has a message even for errors with none', () => {
    const res = parseApiError(new HttpErrorResponse({ status: 500, url: '/x' }));
    expect(getErrorMessage(res).length).toBeGreaterThan(3);
  });
});
