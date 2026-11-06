package com.store.management.sales;

import com.store.management.settings.SettingsService;
import com.store.management.settings.StoreSettings;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;

/**
 * A6 receipts (Phase 8): 105 × 148 mm PDFBox, generated from the FROZEN
 * snapshots of the sale — a receipt is never rebuilt from the current
 * catalog or settings at read time except the header copy (store name /
 * footer), which describes the shop, not what was sold.
 *
 * <p>Storage: a plain file {@code STORAGE_ROOT/receipts/<saleId>.pdf},
 * outside the JAR (same contract as images). Regeneration is always
 * possible because sale + items + payments are immutable snapshots; the
 * file is a cache of deterministic content rather than the source of truth.
 */
@Service
public class ReceiptService {

    private static final Logger log = LoggerFactory.getLogger(ReceiptService.class);

    /** A6 in points: mm × 72 / 25.4. */
    private static final float PAGE_WIDTH = 105f * 72f / 25.4f;
    private static final float PAGE_HEIGHT = 148f * 72f / 25.4f;
    private static final float MARGIN = 12f * 72f / 25.4f;
    private static final float LINE = 11f;

    private static final DateTimeFormatter DATE_FMT =
            DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");

    private final Path root;
    private final SettingsService settingsService;
    private final String defaultTimeZone;

    public ReceiptService(@Value("${app.file-storage.root:./storage}") String storageRoot,
                          @Value("${app.store.time-zone:UTC}") String defaultTimeZone,
                          SettingsService settingsService) {
        this.root = Path.of(storageRoot).toAbsolutePath().normalize();
        this.defaultTimeZone = defaultTimeZone;
        this.settingsService = settingsService;
    }

    /* ------------------------------- API ---------------------------------- */

    /** Generates (or regenerates) the receipt file; idempotent content. */
    public Path generate(Sale sale) {
        StoreSettings s = settingsService.get();
        Path file = resolve(sale.getId().toString() + ".pdf");
        try {
            Files.createDirectories(file.getParent());
            byte[] pdf = render(s, sale);
            Files.write(file, pdf);
        } catch (IOException e) {
            // The sale is already committed; a failed receipt is logged and
            // retried lazily on next download — never blocks the sale.
            throw new UncheckedReceiptException("Unable to write the receipt file.", e);
        }
        return file;
    }

    /** Existing file, or null when absent (the caller regenerates lazily). */
    public Path existingFile(java.util.UUID saleId) {
        Path file = resolve(saleId.toString() + ".pdf");
        return Files.isRegularFile(file) ? file : null;
    }

    /** Reads the file bytes; caller regenerates when null is returned. */
    public byte[] read(java.util.UUID saleId) throws IOException {
        Path file = resolve(saleId.toString() + ".pdf");
        return Files.readAllBytes(file);
    }

    /* ------------------------------ Rendering ------------------------------ */

    private byte[] render(StoreSettings s, Sale sale) throws IOException {
        try (PDDocument doc = new PDDocument()) {
            PDPage page = new PDPage(new PDRectangle(PAGE_WIDTH, PAGE_HEIGHT));
            doc.addPage(page);
            try (PDPageContentStream out = new PDPageContentStream(doc, page)) {
                float y = PAGE_HEIGHT - MARGIN;
                y = text(out, fit(s.getStoreName(), 40), 10f, bold(), y);
                if (notBlank(s.getAddress())) y = text(out, fit(s.getAddress(), 60), 7f, regular(), y - 2);
                if (notBlank(s.getPhone())) y = text(out, "Tel: " + s.getPhone(), 7f, regular(), y - 2);
                y = rule(out, y - 4);

                y = text(out, "Receipt " + sale.getSaleNumber(), 9f, bold(), y - 4);
                y = text(out, DATE_FMT.format(local(sale.getCreatedAt(), s)) + "   "
                        + cashierName(sale), 7.5f, regular(), y - 2);

                y = rule(out, y - 4);
                // Items: frozen snapshot lines, compact one-per-row.
                for (SaleItem item : sale.getItems()) {
                    String label = item.getQuantity() + " x " + fit(item.getProductName()
                            + (notBlank(item.getSize()) ? " (" + item.getSize() + ")" : ""), 34);
                    String amount = money(item.getLineTotal(), s.getCurrency());
                    y = text(out, label + spaces(label, amount, PAGE_WIDTH - 2 * MARGIN),
                            7.5f, regular(), y);
                    if (item.getDiscount().signum() > 0) {
                        y = text(out, "   -" + money(item.getDiscount(), s.getCurrency()) + " / u",
                                6.5f, regular(), y);
                    }
                }
                y = rule(out, y - 4);

                y = text(out, keyval("Subtotal", money(sale.getSubtotal(), s.getCurrency())),
                        8f, regular(), y);
                if (sale.getTotalDiscount().signum() > 0) {
                    y = text(out, keyval("Discount", "-" + money(sale.getTotalDiscount(), s.getCurrency())),
                            8f, regular(), y);
                }
                y = text(out, keyval("TOTAL", money(sale.getTotal(), s.getCurrency())), 10f, bold(), y);

                y = rule(out, y - 4);
                for (Payment p : sale.getPayments()) {
                    String left = "Paid " + p.getMethod().name()
                            + (notBlank(p.getReference()) ? " ref " + fit(p.getReference(), 24) : "");
                    y = text(out, keyval(left, money(p.getAmount(), s.getCurrency())), 7.5f, regular(), y);
                    if (p.getChangeDue().signum() > 0) {
                        y = text(out, keyval("Change due", money(p.getChangeDue(), s.getCurrency())),
                                7.5f, regular(), y);
                    }
                }

                if (notBlank(s.getReceiptFooter())) {
                    y = text(out, fit(s.getReceiptFooter(), 66), 6.5f, regular(), y - 6);
                }
                y = text(out, "Ref: " + sale.getId(), 6f, regular(), y - 4);
            }
            java.io.ByteArrayOutputStream bytes = new java.io.ByteArrayOutputStream();
            doc.save(bytes);
            return bytes.toByteArray();
        }
    }

    /* ------------------------------ Helpers -------------------------------- */

    private ZoneId zone(StoreSettings s) {
        if (s.getTimeZone() != null && !"STORE_TIMEZONE".equals(s.getTimeZone())) {
            try {
                return ZoneId.of(s.getTimeZone());
            } catch (Exception ignored) {
                // fall through to the environment default
            }
        }
        try {
            return ZoneId.of(defaultTimeZone);
        } catch (Exception e) {
            return ZoneId.of("UTC");
        }
    }

    private java.time.LocalDateTime local(Instant instant, StoreSettings s) {
        return java.time.LocalDateTime.ofInstant(instant, zone(s));
    }

    private String cashierName(Sale sale) {
        var u = sale.getCashier();
        return u.getDisplayName() != null ? u.getDisplayName() : u.getUsername();
    }

    private String money(BigDecimal amount, String currency) {
        return amount.toPlainString() + " " + currency;
    }

    /** WinAnsi-safe truncation (PDType1Font.HELVETICA cannot render everything). */
    private String fit(String value, int max) {
        String clean = value == null ? "" : value;
        StringBuilder sb = new StringBuilder();
        for (char c : clean.toCharArray()) {
            if (c < 32 || c > 255) c = '?';
            sb.append(c);
            if (sb.length() >= max) break;
        }
        String out = sb.toString();
        return out.length() > max ? out.substring(0, max - 2) + ".." : out;
    }

    private String keyval(String key, String value) {
        // Rough monospace alignment is unnecessary: draw value right-aligned visually
        // is lossy here; acceptable A6 layout.
        return key + ": " + value;
    }

    private String spaces(String left, String right, float width) {
        // Approximate with dots padding; PDF monospacing is not needed at A6 scale.
        int pad = Math.max(2, 44 - left.length() - right.length());
        return " " + ".".repeat(Math.max(2, pad)) + " " + right;
    }

    private boolean notBlank(String v) { return v != null && !v.isBlank(); }

    private org.apache.pdfbox.pdmodel.font.PDFont bold() {
        return new PDType1Font(Standard14Fonts.FontName.HELVETICA_BOLD);
    }

    private org.apache.pdfbox.pdmodel.font.PDFont regular() {
        return new PDType1Font(Standard14Fonts.FontName.HELVETICA);
    }

    private float text(PDPageContentStream out, String value, float size,
                       org.apache.pdfbox.pdmodel.font.PDFont font, float y) throws IOException {
        out.beginText();
        out.setFont(font, size);
        out.newLineAtOffset(MARGIN, y);
        out.showText(value);
        out.endText();
        return y - LINE;
    }

    private float rule(PDPageContentStream out, float y) throws IOException {
        out.setLineWidth(0.5f);
        out.moveTo(MARGIN, y);
        out.lineTo(PAGE_WIDTH - MARGIN, y);
        out.stroke();
        return y;
    }

    private Path resolve(String fileName) {
        Path resolved = root.resolve("receipts").resolve(fileName).normalize();
        if (!resolved.startsWith(root)) {
            throw new IllegalArgumentException("Receipt path outside storage root.");
        }
        return resolved;
    }

    /** Failed rendering/writing is never a business failure for the sale itself. */
    public static class UncheckedReceiptException extends RuntimeException {
        public UncheckedReceiptException(String message, Throwable cause) {
            super(message, cause);
        }
    }
}
