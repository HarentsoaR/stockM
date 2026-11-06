import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { parseApiError } from './api-error';

describe('parseApiError', () => {
  it('parses a well-formed ApiErrorResponse body', () => {
    const res = new HttpErrorResponse({
      status: 400,
      url: '/api/v1/products',
      error: {
        timestamp: '2026-11-06T10:00:00Z',
        httpStatus: 400,
        errorCode: 'VALIDATION_FAILED',
        message: 'One or more fields are invalid.',
        path: '/api/v1/products',
        fieldErrors: [{ field: 'name', message: 'must not be blank' }],
      },
    });
    const err = parseApiError(res);
    expect(err.errorCode).toBe('VALIDATION_FAILED');
    expect(err.httpStatus).toBe(400);
    expect(err.fieldErrors).toHaveLength(1);
    expect(err.fieldErrors[0].field).toBe('name');
  });

  it('falls back to HTTP status mapping when the body is not an error shape', () => {
    const res = new HttpErrorResponse({ status: 500, url: '/api/v1/x', error: 'boom' });
    const err = parseApiError(res);
    expect(err.errorCode).toBe('INTERNAL_ERROR');
    expect(err.httpStatus).toBe(500);
    expect(err.fieldErrors).toEqual([]);
  });

  it('maps network failures (status 0) to a NETWORK_ERROR code', () => {
    const res = new HttpErrorResponse({ status: 0, url: '/api/v1/x' });
    const err = parseApiError(res);
    expect(err.errorCode).toBe('NETWORK_ERROR');
    expect(err.httpStatus).toBe(0);
  });

  it('keeps the stock-changed code intact so the POS can react to it', () => {
    const res = new HttpErrorResponse({
      status: 409,
      url: '/api/v1/sales/checkout',
      error: { errorCode: 'STOCK_CHANGED_WHILE_CHECKOUT', httpStatus: 409, message: 'stock changed', timestamp: 'x', path: '/x', fieldErrors: [] },
    });
    expect(parseApiError(res).errorCode).toBe('STOCK_CHANGED_WHILE_CHECKOUT');
  });
});
