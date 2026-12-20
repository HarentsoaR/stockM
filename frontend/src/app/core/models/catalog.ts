/** Product catalog — mirrors com.store.management.products.dto.CatalogDtos. */

/** Category size system, drives which size list applies. */
export type SizeSystem = 'NONE' | 'CLOTHING' | 'SHOE';

export interface CategoryView {
  id: string;
  code: string;
  name: string;
  description: string;
  sizeSystem: SizeSystem;
  allowsColor: boolean;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface CategoryCreateRequest {
  code: string;
  name: string;
  description?: string | null;
  sizeSystem: SizeSystem;
  allowsColor?: boolean | null;
  sortOrder?: number | null;
}

export interface ModelView {
  id: string;
  categoryId: string;
  categoryName: string;
  name: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ModelCreateRequest {
  categoryId: string;
  name: string;
}

export interface ColorView {
  id: string;
  name: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ColorCreateRequest {
  name: string;
}

export interface SizeView {
  id: string;
  system: SizeSystem;
  label: string;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SizeCreateRequest {
  system: SizeSystem;
  label: string;
  sortOrder?: number | null;
}

/** GET /api/v1/products (paginated list row). */
export interface ProductSummaryView {
  id: string;
  name: string;
  isActive: boolean;
  categoryCode: string;
  categoryName: string;
  modelName: string;
  variantCount: number;
  totalStock: number;
  minPrice: number;
  maxPrice: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProductCreateRequest {
  categoryId: string;
  modelId: string;
  name: string;
  description?: string | null;
}

/** Category/model are immutable after creation (backend rejects them). */
export interface ProductUpdateRequest {
  name?: string | null;
  description?: string | null;
}

export interface ProductStatusRequest {
  isActive: boolean;
}

/** GET /api/v1/products/{productId} detail, including its variants. */
export interface ProductView {
  id: string;
  name: string;
  description: string;
  imagePath: string;
  isActive: boolean;
  categoryCode: string;
  categoryName: string;
  modelId: string;
  modelName: string;
  sizeSystem: SizeSystem;
  variants: VariantView[];
  createdAt: string;
  updatedAt: string;
}

/** GET /api/v1/products/{productId}/variants and /api/v1/variants rows. */
export interface VariantView {
  id: string;
  productId: string;
  productName: string;
  categoryCode: string;
  modelName: string;
  color: string;
  size: string;
  reference: string;
  price: number;
  imagePath?: string | null;
  stockQuantity: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface VariantCreateRequest {
  colorId?: string | null;
  sizeId?: string | null;
  reference: string;
  price: number;
}

/** Partial update: null/undefined field = untouched. */
export interface VariantUpdateRequest {
  colorId?: string | null;
  sizeId?: string | null;
  reference?: string | null;
  price?: number | null;
  isActive?: boolean | null;
}

/** GET /api/v1/products — filter params. */
export interface ProductListParams {
  search?: string;
  categoryId?: string;
  modelId?: string;
  isActive?: boolean;
}

/** GET /api/v1/variants — filter params. */
export interface VariantListParams {
  productId?: string;
  categoryId?: string;
  colorId?: string;
  sizeId?: string;
  isActive?: boolean;
  search?: string;
}

/** GET /api/v1/products/{productId}/variants — filter params. */
export interface NestedVariantListParams {
  isActive?: boolean;
}
