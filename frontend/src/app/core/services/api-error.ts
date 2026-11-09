import { HttpErrorResponse } from '@angular/common/http';
import { ApiError, ApiFieldError } from '../models/api';
import { getErrorMessage } from './error-messages';

const EMPTY_FIELD_ERRORS: ApiFieldError[] = [];

/**
 * Normalizes any HttpErrorResponse into the backend's ApiError contract.
 * Backend bodies match ApiErrorResponse, but network failures, HTML error
 * pages and pure-text bodies happen: they fall back to status-based codes
 * instead of crashing the UI.
 */
export function parseApiError(res: HttpErrorResponse): ApiError {
  const body = res.error;
  if (
    body &&
    typeof body === 'object' &&
    typeof (body as Record<string, unknown>)['errorCode'] === 'string'
  ) {
    const b = body as Partial<ApiError>;
    // `message` is the French staff-facing text; the raw backend wording is
    // not exposed to the UI. The interceptor keeps toasting only non-silent
    // errors, so any catch-block fallback `e?.message` is French by design.
    return {
      timestamp: b.timestamp ?? new Date().toISOString(),
      // res.status is the wire-level truth; backend field is informational.
      httpStatus: res.status || b.httpStatus || 0,
      errorCode: b.errorCode ?? 'INTERNAL_ERROR',
      message: getErrorMessage({ ...(b as ApiError), httpStatus: res.status } as ApiError),
      path: b.path ?? res.url ?? '',
      fieldErrors: Array.isArray(b.fieldErrors) ? b.fieldErrors : EMPTY_FIELD_ERRORS,
    };
  }
  if (res.status === 0) {
    return {
      timestamp: new Date().toISOString(),
      httpStatus: 0,
      errorCode: 'NETWORK_ERROR',
      message: 'Le serveur est injoignable.',
      path: res.url ?? '',
      fieldErrors: EMPTY_FIELD_ERRORS,
    };
  }
  const statusCode = fallbackCode(res.status);
  return {
    timestamp: new Date().toISOString(),
    httpStatus: res.status,
    errorCode: statusCode,
    message: defaultFrenchMessage(statusCode),
    path: res.url ?? '',
    fieldErrors: EMPTY_FIELD_ERRORS,
  };
}

function fallbackCode(status: number): string {
  if (status === 404) {
    return 'RESOURCE_NOT_FOUND';
  }
  if (status === 403) {
    return 'ACCESS_DENIED';
  }
  if (status === 401) {
    return 'UNAUTHENTICATED';
  }
  return 'INTERNAL_ERROR';
}

function defaultFrenchMessage(code: string): string {
  switch (code) {
    case 'RESOURCE_NOT_FOUND':
      return 'Ressource introuvable.';
    case 'ACCESS_DENIED':
      return "Vous n'avez pas la permission d'effectuer cette opération.";
    case 'UNAUTHENTICATED':
      return 'Authentification requise.';
    default:
      return "Une erreur inattendue s'est produite.";
  }
}
