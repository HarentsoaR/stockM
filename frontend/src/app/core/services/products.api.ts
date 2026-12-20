import { Injectable } from '@angular/core';
import { PageResponse } from '../models/api';
import {
  CategoryCreateRequest,
  CategoryView,
  ColorCreateRequest,
  ColorView,
  ModelCreateRequest,
  ModelView,
  NestedVariantListParams,
  ProductCreateRequest,
  ProductListParams,
  ProductStatusRequest,
  ProductSummaryView,
  ProductUpdateRequest,
  ProductView,
  SizeCreateRequest,
  SizeSystem,
  SizeView,
  VariantCreateRequest,
  VariantListParams,
  VariantUpdateRequest,
  VariantView,
} from '../models/catalog';
import { BaseApi } from './base.api';

/** Mirrors ProductController, ProductVariantController, ProductImageController
 *  and CatalogDataController. */
@Injectable({ providedIn: 'root' })
export class ProductsApi extends BaseApi {
  list(params?: ProductListParams, page?: { page?: number; size?: number; sort?: string }) {
    return this.http.get<PageResponse<ProductSummaryView>>(`${this.baseUrl}/products`, {
      params: this.params(params, page),
    });
  }

  get(productId: string) {
    return this.http.get<ProductView>(`${this.baseUrl}/products/${productId}`);
  }

  create(body: ProductCreateRequest) {
    return this.http.post<ProductView>(`${this.baseUrl}/products`, body);
  }

  update(productId: string, body: ProductUpdateRequest) {
    return this.http.put<ProductView>(`${this.baseUrl}/products/${productId}`, body);
  }

  setStatus(productId: string, body: ProductStatusRequest) {
    return this.http.patch<ProductView>(`${this.baseUrl}/products/${productId}/status`, body);
  }

  listVariants(productId: string, params?: NestedVariantListParams) {
    return this.http.get<PageResponse<VariantView>>(
      `${this.baseUrl}/products/${productId}/variants`,
      { params: this.params(params) },
    );
  }

  createVariant(productId: string, body: VariantCreateRequest) {
    return this.http.post<VariantView>(`${this.baseUrl}/products/${productId}/variants`, body);
  }

  updateVariant(variantId: string, body: VariantUpdateRequest) {
    return this.http.put<VariantView>(`${this.baseUrl}/variants/${variantId}`, body);
  }

  /** Allowed only when the variant has no stock and no movement history. */
  deleteVariant(variantId: string) {
    return this.http.delete<void>(`${this.baseUrl}/variants/${variantId}`);
  }

  getVariant(variantId: string) {
    return this.http.get<VariantView>(`${this.baseUrl}/variants/${variantId}`);
  }

  searchVariants(params?: VariantListParams, page?: { page?: number; size?: number; sort?: string }) {
    return this.http.get<PageResponse<VariantView>>(`${this.baseUrl}/variants`, {
      params: this.params(params, page),
    });
  }

  /** Uploads a product image (multipart, param name `file`). */
  uploadImage(productId: string, file: File) {
    const form = new FormData();
    form.set('file', file);
    return this.http.post<{ imagePath: string }>(`${this.baseUrl}/products/${productId}/image`, form);
  }

  deleteImage(productId: string) {
    return this.http.delete<void>(`${this.baseUrl}/products/${productId}/image`);
  }

  /** Uploads a variant (colour) picture (multipart, param name `file`). */
  uploadVariantImage(variantId: string, file: File) {
    const form = new FormData();
    form.set('file', file);
    return this.http.post<{ imagePath: string }>(`${this.baseUrl}/variants/${variantId}/image`, form);
  }

  deleteVariantImage(variantId: string) {
    return this.http.delete<void>(`${this.baseUrl}/variants/${variantId}/image`);
  }

  /**
   * Direct URL usable as `<img src>` (cookie-authenticated). Pass the
   * variant's `variantImagePath` as `version` so a replaced picture gets a
   * brand-new URL and the browser never shows a stale cached copy.
   */
  variantImageUrl(variantId: string, version?: string | null): string {
    const base = `${this.baseUrl}/variants/${variantId}/image`;
    return version ? `${base}?v=${encodeURIComponent(version)}` : base;
  }

  /**
   * Direct URL usable as `<img src>` (cookie-authenticated). Pass the product's
   * `imagePath` as `version` so a replaced picture gets a brand-new URL and the
   * browser never shows a stale cached copy.
   */
  imageUrl(productId: string, version?: string | null): string {
    const base = `${this.baseUrl}/products/${productId}/image`;
    return version ? `${base}?v=${encodeURIComponent(version)}` : base;
  }
}

/** Mirrors CatalogDataController (/api/v1/catalog). */
@Injectable({ providedIn: 'root' })
export class CatalogDataApi extends BaseApi {
  categories() {
    return this.http.get<CategoryView[]>(`${this.baseUrl}/catalog/categories`);
  }

  models(categoryId: string) {
    return this.http.get<ModelView[]>(`${this.baseUrl}/catalog/models`, {
      params: this.params({ categoryId }),
    });
  }

  colors() {
    return this.http.get<ColorView[]>(`${this.baseUrl}/catalog/colors`);
  }

  sizes(system: SizeSystem) {
    return this.http.get<SizeView[]>(`${this.baseUrl}/catalog/sizes`, {
      params: this.params({ system }),
    });
  }

  createCategory(body: CategoryCreateRequest) {
    return this.http.post<CategoryView>(`${this.baseUrl}/catalog/categories`, body);
  }

  setCategoryStatus(categoryId: string, isActive: boolean) {
    return this.http.patch<CategoryView>(`${this.baseUrl}/catalog/categories/${categoryId}/status`, {
      isActive,
    });
  }

  createModel(body: ModelCreateRequest) {
    return this.http.post<ModelView>(`${this.baseUrl}/catalog/models`, body);
  }

  setModelStatus(modelId: string, isActive: boolean) {
    return this.http.patch<ModelView>(`${this.baseUrl}/catalog/models/${modelId}/status`, {
      isActive,
    });
  }

  createColor(body: ColorCreateRequest) {
    return this.http.post<ColorView>(`${this.baseUrl}/catalog/colors`, body);
  }

  createSize(body: SizeCreateRequest) {
    return this.http.post<SizeView>(`${this.baseUrl}/catalog/sizes`, body);
  }
}
