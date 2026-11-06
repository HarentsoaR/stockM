import { Injectable } from '@angular/core';
import { PageResponse } from '../models/api';
import {
  AdjustmentRequest,
  InventoryItemView,
  InventoryListParams,
  MovementDirection,
  MovementListParams,
  MovementType,
  MovementView,
  StockInRequest,
} from '../models/inventory';
import { BaseApi } from './base.api';

/** Mirrors InventoryController (/api/v1/inventory). */
@Injectable({ providedIn: 'root' })
export class InventoryApi extends BaseApi {
  list(params?: InventoryListParams, page?: { page?: number; size?: number; sort?: string }) {
    return this.http.get<PageResponse<InventoryItemView>>(`${this.baseUrl}/inventory`, {
      params: this.params(params, page),
    });
  }

  lowStock(threshold?: number, page?: { page?: number; size?: number }) {
    return this.http.get<PageResponse<InventoryItemView>>(`${this.baseUrl}/inventory/low-stock`, {
      params: this.params({ threshold }, page),
    });
  }

  stockIn(body: StockInRequest) {
    return this.http.post<MovementView>(`${this.baseUrl}/inventory/stock-in`, body);
  }

  adjust(body: AdjustmentRequest) {
    return this.http.post<MovementView>(`${this.baseUrl}/inventory/adjustments`, body);
  }

  movements(params?: MovementListParams, page?: { page?: number; size?: number; sort?: string }) {
    return this.http.get<PageResponse<MovementView>>(`${this.baseUrl}/inventory/movements`, {
      params: this.params(params, page),
    });
  }

  movementsForVariant(variantId: string, page?: { page?: number; size?: number }) {
    return this.http.get<PageResponse<MovementView>>(
      `${this.baseUrl}/inventory/variants/${variantId}/movements`,
      { params: this.params(undefined, page) },
    );
  }
}

