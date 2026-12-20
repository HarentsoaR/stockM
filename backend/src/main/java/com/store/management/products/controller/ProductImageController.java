package com.store.management.products.controller;

import com.store.management.common.exception.ResourceNotFoundException;
import com.store.management.common.storage.ImageStorage;
import com.store.management.common.storage.ImageStorage.ReadResult;
import com.store.management.products.Product;
import com.store.management.products.repository.ProductRepository;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.Map;
import java.util.UUID;

/**
 * Product image (Phase 5, Step 12). One image per product, stored on disk
 * under the external storage root; the DB keeps the relative path only.
 * Upload/replace: ADMIN / MANAGER; retrieval: any
 * authenticated user (browser <img> tags work with the session cookie).
 */
@RestController
@RequestMapping("/api/v1/products/{productId}/image")
@Tag(name = "product-image", description = "Product picture upload, retrieval, removal")
@SecurityRequirement(name = "sessionCookie")
public class ProductImageController {

    private final ProductRepository productRepository;
    private final ImageStorage imageStorage;

    public ProductImageController(ProductRepository productRepository, ImageStorage imageStorage) {
        this.productRepository = productRepository;
        this.imageStorage = imageStorage;
    }

    @Operation(summary = "Upload / replace the product picture (jpg, png, webp; max 5 MB)")
    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public Map<String, String> upload(@PathVariable UUID productId,
                                      @RequestParam("file") MultipartFile file) {
        Product product = requireProduct(productId);
        byte[] content;
        try {
            content = file.getBytes();
        } catch (IOException e) {
            throw new UncheckedIOException("Unable to read the uploaded file.", e);
        }
        String newRelativePath = imageStorage.store(content);
        String previous = product.getImagePath();
        product.setImagePath(newRelativePath);
        productRepository.saveAndFlush(product);
        // Old file removed only after the DB commit succeeded.
        if (previous != null && !previous.equals(newRelativePath)) {
            imageStorage.deleteAfterCommit(previous);
        }
        return Map.of("imagePath", newRelativePath);
    }

    @Operation(summary = "Retrieve the product picture as binary content")
    @GetMapping
    public ResponseEntity<byte[]> get(@PathVariable UUID productId) {
        Product product = requireProduct(productId);
        if (product.getImagePath() == null) {
            throw new ResourceNotFoundException("Image", productId);
        }
        ReadResult image = imageStorage.read(product.getImagePath());
        // The image URL is versioned by the browser (…/image?v=<imagePath>)
        // and every upload generates a new UUID filename, so the content for
        // a given URL never changes → safe to cache immutably. A replacement
        // therefore shows up immediately instead of serving a stale copy.
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(image.contentType()))
                .header("Content-Disposition", "inline")
                .header("Cache-Control", "private, max-age=31536000, immutable")
                .eTag("\"" + product.getImagePath() + "\"")
                .body(image.content());
    }

    @Operation(summary = "Remove the product picture (idempotent)")
    @DeleteMapping
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public ResponseEntity<Void> delete(@PathVariable UUID productId) {
        Product product = requireProduct(productId);
        String previous = product.getImagePath();
        if (previous != null) {
            product.setImagePath(null);
            productRepository.saveAndFlush(product);
            imageStorage.deleteAfterCommit(previous);
        }
        return ResponseEntity.noContent().build();
    }

    private Product requireProduct(UUID productId) {
        return productRepository.findById(productId)
                .orElseThrow(() -> new ResourceNotFoundException("Product", productId));
    }
}
