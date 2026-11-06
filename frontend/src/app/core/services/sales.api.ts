import { Injectable } from '@angular/core';
import { PageResponse } from '../models/api';
import {
  CheckoutRequest,
  PaymentMethod,
  SaleItemView,
  SaleListParams,
  SaleStatus,
  SaleSummaryView,
  SaleView,
  SalesCatalogParams,
} from '../models/sales';
import { InventoryItemView } from '../models/inventory';
import { BaseApi } from './base.api';

/** Mirrors SaleController (/api/v1/sales). */
@Injectable({ providedIn: 'root' })
export class SalesApi extends BaseApi {
  /** POS catalog: only active variants with stock > 0. */
  catalog(params?: SalesCatalogParams, page?: { page?: number; size?: number; sort?: string }) {
    return this.http.get<PageResponse<InventoryItemView>>(`${this.baseUrl}/sales/catalog`, {
      params: this.params(params, page),
    });
  }

  /**
   * Submits the cart. `idempotencyKey` must be a client-generated UUID kept
   * stable across retries of the same attempt: a duplicate POST with the
   * same key returns the original sale (200 replay), never a second sale.
   */
  checkout(body: CheckoutRequest) {
    return this.http.post<SaleView>(`${this.baseUrl}/sales/checkout`, body);
  }

  get(saleId: string) {
    return this.http.get<SaleView>(`${this.baseUrl}/sales/${saleId}`);
  }

  items(saleId: string) {
    return this.http.get<SaleItemView[]>(`${this.baseUrl}/sales/${saleId}/items`);
  }

  list(params?: SaleListParams, page?: { page?: number; size?: number; sort?: string }) {
    return this.http.get<PageResponse<SaleSummaryView>>(`${this.baseUrl}/sales`, {
      params: this.params(params, page),
    });
  }

  /** Direct URL usable by <a href> / window.open (cookie-authenticated PDF). */
  receiptUrl(saleId: string): string {
    return `${this.baseUrl}/sales/${saleId}/receipt`;
  }

  cancel(saleId: string, reason: string) {
    return this.http.post<SaleView>(`${this.baseUrl}/sales/${saleId}/cancel`, { reason });
  }
}

export type { PaymentMethod, SaleStatus };
