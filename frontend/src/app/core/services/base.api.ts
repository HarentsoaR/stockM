import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { buildHttpParams } from './http-params';

/**
 * Base of every Api* service: one HttpClient, the /api/v1 base URL and the
 * shared query builder. Sessions are cookie-based (JSESSIONID) and always
 * same-origin — withCredentials makes proxy/dev setups explicit and safe.
 */
@Injectable({ providedIn: 'root' })
export abstract class BaseApi {
  protected readonly http = inject(HttpClient);
  protected readonly baseUrl = environment.apiUrl;

  protected params(
    filters?: object | null,
    page?: { page?: number; size?: number; sort?: string },
  ) {
    return buildHttpParams(filters, page);
  }
}
