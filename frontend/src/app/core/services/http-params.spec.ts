import { HttpParams } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { buildHttpParams } from './http-params';

describe('buildHttpParams', () => {
  it('skips null, undefined and empty-string values', () => {
    const params = buildHttpParams({ search: '', categoryId: null, modelId: undefined, isActive: true });
    expect(String(params)).toBe('isActive=true');
  });

  it('serializes booleans as true/false (Spring boolean binding)', () => {
    expect(String(buildHttpParams({ isActive: false, includeArchived: true })))
      .toBe('isActive=false&includeArchived=true');
  });

  it('serializes numbers and strings as-is', () => {
    expect(String(buildHttpParams({ page: 0, size: 20, search: 't-shirt' })))
      .toBe('page=0&size=20&search=t-shirt');
  });

  it('serializes Date values as ISO instants (dateFrom/dateTo)', () => {
    const d = new Date('2026-01-02T10:00:00Z');
    const raw = String(buildHttpParams({ dateFrom: d }));
    // ":" may stay literal — HttpParams only percent-encodes what it must.
    expect(decodeURIComponent(raw.replace(/\+/g, '%20'))).toBe(`dateFrom=${d.toISOString()}`);
  });

  it('appends page/size/sort from PageRequestParams', () => {
    const params = buildHttpParams({}, { page: 2, size: 50, sort: 'name,asc' });
    expect(String(params)).toBe('page=2&size=50&sort=name,asc');
  });

  it('returns empty params when nothing is provided', () => {
    expect(String(buildHttpParams())).toBe('');
    expect(buildHttpParams(undefined, undefined)).toBeInstanceOf(HttpParams);
  });
});
