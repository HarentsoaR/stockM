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

  it('never surfaces raw backend wording for unknown codes', () => {
    const res = parseApiError(new HttpErrorResponse({ status: 500, url: '/x', error: { errorCode: 'MYSTERY_CODE', message: 'weird text' } }));
    // Unknown codes — and unknown raw English messages — always land on the
    // neutral French fallback so no English reaches the staff UI.
    expect(getErrorMessage(res)).toBe("Cette opération n'a pas abouti. Vérifiez les données puis réessayez.");
  });

  it('maps known backend business-error codes to French', () => {
    for (const code of ['ALREADY_CANCELLED', 'STOCK_INSUFFICIENT', 'LAST_ADMIN_PROTECTED', 'DISCOUNT_LIMIT_EXCEEDED'] as const) {
      const res = parseApiError(new HttpErrorResponse({ status: 409, url: '/x', error: { errorCode: code, message: 'English raw text' } }));
      expect(getErrorMessage(res)).not.toMatch(/English|raw|text/);
      expect(/^[A-ZÀ-Ÿ]/.test(getErrorMessage(res))).toBe(true); // starts a French sentence
    }
  });

  it('has a message even for errors with none', () => {
    const res = parseApiError(new HttpErrorResponse({ status: 500, url: '/x' }));
    expect(getErrorMessage(res).length).toBeGreaterThan(3);
  });
});
