/**
 * Shared API conventions — mirror `com.store.management.common.pagination`
 * and `com.store.management.common.exception.ApiErrorResponse`.
 *
 * The backend omits null fields from JSON (Jackson non_null inclusion):
 * treat response fields as optional unless the backend always sets them.
 */

/** Envelope of every paginated endpoint. */
export interface PageResponse<T> {
  items: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

/** Page-request params accepted by Spring Pageable-backed endpoints. */
export interface PageRequestParams {
  page?: number;
  size?: number;
  /** Spring syntax: `field,direction`, e.g. `name,asc`. */
  sort?: string;
}

/** One entry of the `fieldErrors` list of a validation/business error. */
export interface ApiFieldError {
  field: string;
  message: string;
}

/**
 * Error body produced by `GlobalExceptionHandler` and the security handlers.
 * `errorCode` values: VALIDATION_FAILED, BAD_REQUEST, RESOURCE_NOT_FOUND,
 * CONFLICT, BUSINESS_RULE_VIOLATION, ACCESS_DENIED, UNAUTHENTICATED,
 * AUTH_FAILED, INTERNAL_ERROR, RECEIPT_UNAVAILABLE,
 * IMAGE_TOO_LARGE, IMAGE_TYPE_NOT_SUPPORTED, STOCK_CHANGED_WHILE_CHECKOUT, …
 */
export interface ApiError {
  timestamp: string;
  httpStatus: number;
  errorCode: string;
  message: string;
  path: string;
  fieldErrors: ApiFieldError[];
}

/** Builds Spring sort strings from a typed pair. */
export function sortParam(field: string, direction: 'asc' | 'desc' = 'asc'): string {
  return `${field},${direction}`;
}
