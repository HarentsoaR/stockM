package com.store.management.common.storage;

import com.store.management.common.exception.InvalidRequestException;
import com.store.management.common.exception.ResourceNotFoundException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.UUID;

/**
 * Safe local image storage (Phase 5, Step 12).
 *
 * <p>Security decisions:
 * <ul>
 *   <li>the client NEVER names the file — a collision-resistant UUID name
 *       is generated, the original filename is ignored entirely;</li>
 *   <li>content is verified by MAGIC BYTES, not by the declared content
 *       type (JPEG, PNG, WEBP only — nothing executable);</li>
 *   <li>all paths resolve under a fixed root and are checked against it
 *       (path traversal is rejected);</li>
 *   <li>images live outside the JAR under {@code app.file-storage.root}
 *       (container volume /storage), so rebuilds keep the files.</li>
 * </ul>
 */
@Service
public class ImageStorage {

    /** Hard limit for product images (Step 12). */
    public static final int MAX_IMAGE_BYTES = 5 * 1024 * 1024;

    /** Directory under the storage root; files are stored flat with UUID names. */
    public static final String IMAGE_SUBDIR = "images/stock";

    private final Path root;

    public ImageStorage(@Value("${app.file-storage.root:./storage}") String storageRoot) {
        this.root = Path.of(storageRoot).toAbsolutePath().normalize();
    }

    /** Contract of a stored image: its extension and HTTP content type. */
    public enum ImageFormat {
        JPEG("jpg", "image/jpeg"),
        PNG("png", "image/png"),
        WEBP("webp", "image/webp");

        public final String extension;
        public final String contentType;

        ImageFormat(String extension, String contentType) {
            this.extension = extension;
            this.contentType = contentType;
        }

        static ImageFormat detect(byte[] content) {
            if (content.length >= 3 && content[0] == (byte) 0xFF && content[1] == (byte) 0xD8
                    && content[2] == (byte) 0xFF) {
                return JPEG;
            }
            byte[] pngSignature = new byte[]{(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A};
            if (content.length >= 8 && java.util.Arrays.equals(pngSignature,
                    java.util.Arrays.copyOf(content, 8))) {
                return PNG;
            }
            if (content.length >= 12 && content[0] == 'R' && content[1] == 'I'
                    && content[2] == 'F' && content[3] == 'F'
                    && content[8] == 'W' && content[9] == 'E'
                    && content[10] == 'B' && content[11] == 'P') {
                return WEBP;
            }
            return null;
        }
    }

    /**
     * Stores the bytes as {@code images/stock/<uuid>.<ext>} and returns the
     * RELATIVE path to persist in the database.
     *
     * @throws com.store.management.common.exception.ApiException 415/413 on
     *         invalid type or oversized content
     */
    public String store(byte[] content) {
        byte[] actual = content == null ? new byte[0] : content;
        if (actual.length == 0) {
            throw new InvalidRequestException("Empty image files are not allowed.");
        }
        if (actual.length > MAX_IMAGE_BYTES) {
            throw new ImageRejectedException(
                    "IMAGE_TOO_LARGE", org.springframework.http.HttpStatus.CONTENT_TOO_LARGE,
                    "Images are limited to " + (MAX_IMAGE_BYTES / 1024 / 1024) + " MB.");
        }
        ImageFormat format = ImageFormat.detect(actual);
        if (format == null) {
            throw new ImageRejectedException(
                    "IMAGE_TYPE_NOT_SUPPORTED", org.springframework.http.HttpStatus.UNSUPPORTED_MEDIA_TYPE,
                    "Only JPEG, PNG and WEBP images are accepted.");
        }
        String relative = IMAGE_SUBDIR + "/" + UUID.randomUUID() + "." + format.extension;
        try {
            Path target = resolve(relative);
            Files.createDirectories(target.getParent());
            Files.write(target, actual);
        } catch (IOException e) {
            throw new UncheckedIOException("Unable to store the image on disk.", e);
        }
        return relative;
    }

    /** Reads a stored image; 404 when the path is unknown or the file vanished. */
    public ReadResult read(String relativePath) {
        if (relativePath == null || relativePath.isBlank()) {
            throw new ResourceNotFoundException("Image", "none");
        }
        ImageFormat format = formatOf(relativePath);
        if (format == null) {
            throw new ResourceNotFoundException("Image", relativePath);
        }
        Path path = resolve(relativePath);
        if (!Files.isRegularFile(path)) {
            throw new ResourceNotFoundException("Image", relativePath);
        }
        try {
            return new ReadResult(Files.readAllBytes(path), format.contentType);
        } catch (IOException e) {
            throw new UncheckedIOException("Unable to read the stored image.", e);
        }
    }

    /**
     * Deletes a stored file when it is no longer referenced. Missing files
     * are ignored (idempotent cleanup, no orphan breaks the operation).
     */
    public void delete(String relativePath) {
        if (relativePath == null || relativePath.isBlank() || formatOf(relativePath) == null) {
            return;
        }
        try {
            Files.deleteIfExists(resolve(relativePath));
        } catch (IOException e) {
            // The DB row is the source of truth; a stale file is harmless.
            org.slf4j.LoggerFactory.getLogger(ImageStorage.class)
                    .warn("Could not delete image file {} — {}", relativePath, e.getMessage());
        }
    }

    /**
     * Deletes a replaced/removed file only once the surrounding DB
     * transaction commits; a rollback leaves the current file intact.
     */
    public void deleteAfterCommit(String relativePath) {
        if (relativePath == null || relativePath.isBlank()) {
            return;
        }
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    delete(relativePath);
                }
            });
        } else {
            delete(relativePath);
        }
    }

    private ImageFormat formatOf(String relativePath) {
        String lower = relativePath.toLowerCase();
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) {
            return ImageFormat.JPEG;
        }
        if (lower.endsWith(".png")) {
            return ImageFormat.PNG;
        }
        if (lower.endsWith(".webp")) {
            return ImageFormat.WEBP;
        }
        return null;
    }

    /** Resolves a relative stored path and rejects anything outside the root. */
    private Path resolve(String relativePath) {
        Path resolved = root.resolve(relativePath).normalize();
        if (!resolved.startsWith(root)) {
            throw new InvalidRequestException("The requested path is not allowed.");
        }
        return resolved;
    }

    public record ReadResult(byte[] content, String contentType) {}
}
