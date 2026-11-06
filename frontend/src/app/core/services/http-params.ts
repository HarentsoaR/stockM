import { HttpParams } from '@angular/common/http';
import { PageRequestParams } from '../models/api';

type PrimitiveValue = string | number | boolean | Date | null | undefined;

type FilterRecord = Record<string, string | number | boolean | Date | null | undefined>;

/**
 * Builds HttpParams from a plain filter object plus optional Spring
 * Pageable params. Nulls, undefineds and empty strings are skipped so
 * optional backend filters stay absent instead of arriving as empty
 * strings (which would fail typed param binding).
 *
 * Accepts `object` because TS structural typing will not treat a plain
 * interface (no index signature) as a Record; the implementation here is
 * the only place that iterates entries.
 */
export function buildHttpParams(
  filters?: object | null | undefined,
  page?: PageRequestParams,
): HttpParams {
  let params = new HttpParams();
  if (filters) {
    for (const [key, value] of Object.entries(filters)) {
      if (value === null || value === undefined || value === '') {
        continue;
      }
      if (value instanceof Date) {
        params = params.set(key, value.toISOString());
      } else {
        params = params.set(key, String(value));
      }
    }
  }
  if (page) {
    if (page.page !== undefined) {
      params = params.set('page', String(page.page));
    }
    if (page.size !== undefined) {
      params = params.set('size', String(page.size));
    }
    if (page.sort) {
      params = params.set('sort', page.sort);
    }
  }
  return params;
}
