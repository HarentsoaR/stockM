package com.store.management.products.controller;

import com.store.management.common.exception.ResourceNotFoundException;
import com.store.management.common.storage.ImageStorage;
import com.store.management.common.storage.ImageStorage.ReadResult;
import com.store.management.products.ProductVariant;
import com.store.management.products.repository.ProductVariantRepository;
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
 * Optional per-variant picture (the colour-specific photo). One image per
 * variant, stored on disk under the external storage root; the DB keeps the
 * relative path only. When absent, the catalogue falls back to the product
 * picture. Upload/replace: ADMIN / MANAGER; retrieval: any authenticated
 * user (browser {@code <img>} tags work with the session cookie).
 */
@RestController
@RequestMapping("/api/v1/variants/{variantId}/image")
@Tag(name = "variant-image", description = "Variant picture upload, retrieval, removal")
@SecurityRequirement(name = "sessionCookie")
public class VariantImageController {

    private final ProductVariantRepository variantRepository;
    private final ImageStorage imageStorage;

    public VariantImageController(ProductVariantRepository variantRepository, ImageStorage imageStorage) {
        this.variantRepository = variantRepository;
        this.imageStorage = imageStorage;
    }

    @Operation(summary = "Upload / replace the variant picture (jpg, png, webp; max 5 MB)")
    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public Map<String, String> upload(@PathVariable UUID variantId,
                                      @RequestParam("file") MultipartFile file) {
        ProductVariant variant = requireVariant(variantId);
        byte[] content;
        try {
            content = file.getBytes();
        } catch (IOException e) {
            throw new UncheckedIOException("Unable to read the uploaded file.", e);
        }
        String newRelativePath = imageStorage.store(content);
        String previous = variant.getImagePath();
        variant.setImagePath(newRelativePath);
        try {
            // saveAndFlush also triggers the @Version check: two concurrent
            // replacements cannot silently overwrite each other.
            variantRepository.saveAndFlush(variant);
        } catch (RuntimeException e) {
            // The row did not commit — never leave the freshly stored file
            // behind as an orphan.
            imageStorage.delete(newRelativePath);
            throw e;
        }
        // Old file removed only after the DB commit succeeded.
        if (previous != null && !previous.equals(newRelativePath)) {
            imageStorage.deleteAfterCommit(previous);
        }
        return Map.of("imagePath", newRelativePath);
    }

    @Operation(summary = "Retrieve the variant picture as binary content")
    @GetMapping
    public ResponseEntity<byte[]> get(@PathVariable UUID variantId) {
        ProductVariant variant = requireVariant(variantId);
        if (variant.getImagePath() == null) {
            throw new ResourceNotFoundException("Image", variantId);
        }
        ReadResult image = imageStorage.read(variant.getImagePath());
        // The URL is versioned by the browser (…/image?v=<imagePath>) and
        // every upload generates a new UUID filename, so the content for a
        // given URL never changes → safe to cache immutably.
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(image.contentType()))
                .header("Content-Disposition", "inline")
                .header("Cache-Control", "private, max-age=31536000, immutable")
                .eTag("\"" + variant.getImagePath() + "\"")
                .body(image.content());
    }

    @Operation(summary = "Remove the variant picture (idempotent; product picture still applies)")
    @DeleteMapping
    @PreAuthorize("hasAnyRole('ADMIN','MANAGER')")
    public ResponseEntity<Void> delete(@PathVariable UUID variantId) {
        ProductVariant variant = requireVariant(variantId);
        String previous = variant.getImagePath();
        if (previous != null) {
            variant.setImagePath(null);
            variantRepository.saveAndFlush(variant);
            imageStorage.deleteAfterCommit(previous);
        }
        return ResponseEntity.noContent().build();
    }

    private ProductVariant requireVariant(UUID variantId) {
        return variantRepository.findById(variantId)
                .orElseThrow(() -> new ResourceNotFoundException("ProductVariant", variantId));
    }
}
