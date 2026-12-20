/** Inventory — mirrors com.store.management.inventory.dto.InventoryDtos. */

export type MovementType =
  | 'INITIAL_ENTRY'
  | 'PURCHASE_ENTRY'
  | 'MANUAL_INCREASE'
  | 'MANUAL_DECREASE'
  | 'SALE'
  | 'CUSTOMER_RETURN';

export type MovementDirection = 'IN' | 'OUT';

export type StockStatusFilter = 'IN_STOCK' | 'LOW' | 'ZERO' | string;

/** Row of the inventory screen and low-stock re-cap. */
export interface InventoryItemView {
  variantId: string;
  productId: string;
  productName: string;
  reference: string;
  categoryCode: string;
  categoryName: string;
  modelId: string;
  modelName: string;
  colorName: string;
  sizeLabel: string;
  imagePath: string;
  /** Optional colour-specific picture; null means use the product picture. */
  variantImagePath: string | null;
  price: number;
  stockQuantity: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

/** One immutable stock-movement journal row. */
export interface MovementView {
  id: string;
  variantId: string;
  variantReference: string;
  productName: string;
  movementType: MovementType;
  direction: MovementDirection;
  quantity: number;
  resultingQuantity: number;
  reason: string;
  saleId: string;
  createdBy: string;
  createdAt: string;
}

export interface StockInRequest {
  variantId: string;
  /** Omitted = PURCHASE_ENTRY. Only INITIAL_ENTRY | PURCHASE_ENTRY accepted. */
  movementType?: 'INITIAL_ENTRY' | 'PURCHASE_ENTRY';
  quantity: number;
  source?: string | null;
  note?: string | null;
}

export interface AdjustmentRequest {
  variantId: string;
  movementType: 'MANUAL_INCREASE' | 'MANUAL_DECREASE';
  quantity: number;
  reason: string;
}

export interface MovementListParams {
  variantId?: string;
  type?: MovementType;
  direction?: MovementDirection;
  saleId?: string;
  /** ISO date-times. */
  dateFrom?: string;
  dateTo?: string;
}

export interface InventoryListParams {
  search?: string;
  categoryId?: string;
  modelId?: string;
  colorId?: string;
  sizeId?: string;
  stockStatus?: string;
  includeArchived?: boolean;
}
