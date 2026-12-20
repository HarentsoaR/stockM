/** Sales/checkout — mirrors com.store.management.sales.dto.SaleDtos. */

export type PaymentMethod = 'CASH' | 'CARD';
export type SaleStatus = 'COMPLETED' | 'CANCELLED';

/** Cart line as sent to POST /api/v1/sales/checkout. */
export interface CheckoutItemRequest {
  variantId: string;
  quantity: number;
  /** Optional price override; must be <= catalog price; role-gated backend-side. */
  unitPrice?: number;
}

export interface CheckoutRequest {
  items: CheckoutItemRequest[];
  /** Omitted = CASH. */
  paymentMethod?: PaymentMethod;
  paymentReference?: string | null;
  /** Required for CASH. */
  cashReceived?: number;
  /** Client-generated UUID (<= 64 chars); stable across retries of the same attempt. */
  idempotencyKey: string;
}

/** Payment row of a completed sale. */
export interface PaymentView {
  id: string;
  method: string;
  amount: number;
  amountReceived: number;
  changeDue: number;
  reference: string;
  paidAt: string;
}

/**
 * Sale item snapshot — historical data, never re-derived from the catalog.
 * All price fields are backend-calculated at sale time.
 */
export interface SaleItemView {
  id: string;
  variantId: string;
  productName: string;
  reference: string;
  categoryName: string;
  modelName: string;
  color: string;
  size: string;
  quantity: number;
  unitPrice: number;
  discount: number;
  finalUnitPrice: number;
  lineTotal: number;
}

/** GET /api/v1/sales/{saleId}. */
export interface SaleView {
  id: string;
  saleNumber: string;
  cashierId: string;
  cashierName: string;
  status: SaleStatus;
  paymentMethod: string;
  paymentStatus: string;
  subtotal: number;
  totalDiscount: number;
  total: number;
  createdAt: string;
  updatedAt: string;
  cancelledBy?: string;
  cancelledAt?: string;
  cancelReason?: string;
  payments?: PaymentView[];
  items?: SaleItemView[];
}

/** Row of GET /api/v1/sales (history list). */
export interface SaleSummaryView {
  id: string;
  saleNumber: string;
  cashierId: string;
  cashierName: string;
  status: SaleStatus;
  paymentMethod: string;
  subtotal: number;
  totalDiscount: number;
  total: number;
  createdAt: string;
  updatedAt: string;
}

export interface SaleListParams {
  saleNumberLike?: string;
  dateFrom?: string;
  dateTo?: string;
  cashierId?: string;
  paymentMethod?: PaymentMethod;
  status?: SaleStatus;
  minTotal?: number;
  maxTotal?: number;
}

export interface SalesCatalogParams {
  search?: string;
  categoryId?: string;
  modelId?: string;
  colorId?: string;
  sizeId?: string;
}

export interface CheckoutResponse {
  sale: SaleView;
  /** True when the server answered by replaying an existing sale (HTTP 200). */
  replay: boolean;
}
