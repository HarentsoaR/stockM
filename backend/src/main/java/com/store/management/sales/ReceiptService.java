package com.store.management.sales;

import com.store.management.settings.SettingsService;
import com.store.management.settings.StoreSettings;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.common.PDRectangle;
import org.apache.pdfbox.pdmodel.font.PDFont;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.awt.Color;
import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;

/**
 * A6 receipts (Phase 8, restyled Phase 17): 105 × 148 mm PDFBox, generated
 * from the FROZEN snapshots of the sale — a receipt is never rebuilt from the
 * current catalog or settings at read time except the header copy (store name /
 * footer), which describes the shop, not what was sold.
 *
 * <p>Storage: a plain file {@code STORAGE_ROOT/receipts/<saleId>.pdf},
 * outside the JAR (same contract as images). Regeneration is always
 * possible because sale + items + payments are immutable snapshots; the
 * file is a cache of deterministic content rather than the source of truth.
 *
 * <p>Visual system: derived from the app's Starbucks warm-retail contract —
 * House Green (#1e3932) header band with the store identity in white, Green
 * Accent (#00754a) for the remise/label tint, warm gray body ink. Amounts are
 * truly right-aligned (measured with the font metrics — no dot leaders).
 */
@Service
public class ReceiptService {

    private static final Logger log = LoggerFactory.getLogger(ReceiptService.class);

    /** A6 in points: mm × 72 / 25.4. */
    private static final float PAGE_WIDTH = 105f * 72f / 25.4f;
    private static final float PAGE_HEIGHT = 148f * 72f / 25.4f;
    private static final float MARGIN = 11f * 72f / 25.4f;
    private static final float LINE = 12f;

    /** Warm-retail palette (same hex values as the frontend token map). */
    private static final Color HOUSE = new Color(0x1e3932);
    private static final Color GREEN = new Color(0x00754a);
    private static final Color INK = new Color(0x212121);
    private static final Color GRAY = new Color(0x6e6e6e);
    private static final Color HAIRLINE = new Color(0xd6dbde);
    private static final Color ON_HOUSE = new Color(0xf2f0eb);

    private static final DateTimeFormatter DATE_FMT =
            DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");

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
            float contentWidth = PAGE_WIDTH - 2 * MARGIN;
            float rightEdge = PAGE_WIDTH - MARGIN;

            try (PDPageContentStream out = new PDPageContentStream(doc, page)) {
                /* ---- Header band: House Green, store identity in white ---- */
                boolean hasContact = notBlank(s.getAddress()) || notBlank(s.getPhone());
                float band = hasContact ? 62f : 46f;
                out.setNonStrokingColor(HOUSE);
                out.addRect(0, PAGE_HEIGHT - band, PAGE_WIDTH, band);
                out.fill();

                String storeName = fit(s.getStoreName(), 40);
                float nameSize = 13f;
                while (nameSize > 9f && width(storeName, bold(), nameSize) > contentWidth) {
                    nameSize -= 0.5f;
                }
                text(out, storeName, centered(storeName, bold(), nameSize),
                        PAGE_HEIGHT - band + band / 2f - (hasContact ? 8f : 3f), nameSize, bold(), ON_HOUSE);

                if (hasContact) {
                    String contact = notBlank(s.getAddress()) ? s.getAddress() : "";
                    if (notBlank(s.getPhone())) {
                        contact = contact.isBlank() ? "Tél : " + s.getPhone() : contact + " · Tél : " + s.getPhone();
                    }
                    contact = fit(contact, 62);
                    text(out, contact, centered(contact, regular(), 6.4f),
                            PAGE_HEIGHT - band + band / 2f - 20f, 6.4f, regular(), ON_HOUSE);
                }

                /* ---- Title row: REÇU + sale number ---- */
                float y = PAGE_HEIGHT - band - 16f;
                y = text(out, "REÇU", MARGIN, y, 10.5f, bold(), GREEN);
                text(out, sale.getSaleNumber(), right(sale.getSaleNumber(), bold(), 9f, rightEdge),
                        y + LINE, 9f, bold(), INK);
                String cashier = "Par " + cashierName(sale);
                y = text(out, DATE_FMT.format(local(sale.getCreatedAt(), s)), MARGIN, y - 1, 6.8f, regular(), GRAY);
                text(out, cashier, right(cashier, regular(), 6.8f, rightEdge), y + LINE, 6.8f, regular(), GRAY);

                y = rule(out, y - 5, HAIRLINE, 0.6f) - 9f;

                /* ---- Items: frozen snapshot lines ---- */
                for (SaleItem item : sale.getItems()) {
                    String label = item.getQuantity() + " × " + item.getProductName()
                            + (notBlank(item.getSize()) ? " (" + item.getSize() + ")" : "");
                    label = fit(label, 40);
                    y = text(out, label, MARGIN, y, 7.4f, regular(), INK);
                    String amount = money(item.getLineTotal(), s.getCurrency());
                    text(out, amount, right(amount, bold(), 7.4f, rightEdge), y + LINE, 7.4f, bold(), INK);
                    if (item.getDiscount().signum() > 0) {
                        String disc = "   Remise -" + money(item.getDiscount(), s.getCurrency()) + " /u";
                        y = text(out, disc, MARGIN, y, 6.3f, regular(), GREEN);
                    }
                }

                y = rule(out, y - 5, HAIRLINE, 0.6f) - 9f;

                /* ---- Totals ---- */
                y = row(out, "Sous-total", money(sale.getSubtotal(), s.getCurrency()),
                        7.6f, false, GRAY, INK, y);
                if (sale.getTotalDiscount().signum() > 0) {
                    y = row(out, "Remise", "-" + money(sale.getTotalDiscount(), s.getCurrency()),
                            7.6f, false, GREEN, GREEN, y);
                }
                y = row(out, "TOTAL", money(sale.getTotal(), s.getCurrency()), 11.5f, true, HOUSE, HOUSE, y - 3f);

                /* FMG equivalent (1 Ar = 5 FMG) — Malagasy dual display,
                 * only when the store currency is the Ariary. */
                if ("MGA".equalsIgnoreCase(s.getCurrency()) || "ARI".equalsIgnoreCase(s.getCurrency())) {
                    String fmg = "Soit " + fmg(sale.getTotal());
                    y = text(out, fmg, right(fmg, regular(), 6.4f, rightEdge), y - 1f, 6.4f, regular(), GRAY);
                }

                y = rule(out, y - 4, HOUSE, 0.9f) - 8f;

                /* ---- Payments ---- */
                for (Payment p : sale.getPayments()) {
                    String left = "Payé — " + methodName(p)
                            + (notBlank(p.getReference()) ? " (" + fit(p.getReference(), 22) + ")" : "");
                    // Cash receipts show what the customer handed over (the
                    // applied net amount is already the TOTAL row); card
                    // payments have received == amount.
                    BigDecimal shown = p.getAmountReceived() != null
                            && p.getAmountReceived().signum() > 0 ? p.getAmountReceived() : p.getAmount();
                    y = row(out, left, money(shown, s.getCurrency()), 7.3f, false, GRAY, INK, y);
                    if (p.getChangeDue().signum() > 0) {
                        y = row(out, "Monnaie à rendre", money(p.getChangeDue(), s.getCurrency()),
                                7.3f, false, GRAY, INK, y);
                    }
                }

                /* ---- Footer ---- */
                if (notBlank(s.getReceiptFooter())) {
                    y = footer(out, fit(s.getReceiptFooter(), 58), y - 10);
                }
                y = footer(out, "Merci de votre visite !", y - 2);

                String ref = "Réf : " + sale.getId();
                text(out, ref, centered(ref, regular(), 5.6f), y - 8, 5.6f, regular(), GRAY);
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

    /** Wire enum → French display label (mirrors frontend labels.ts). */
    private String methodName(Payment p) {
        return switch (p.getMethod().name()) {
            case "CASH" -> "Espèces";
            case "CARD" -> "Carte";
            default -> p.getMethod().name();
        };
    }

    /**
     * French money: decimal comma, € for EUR, raw ISO code otherwise.
     * Malagasy Ariary (ISO MGA; legacy free-text ARI) renders in Malagasy
     * format: space-grouped thousands + "Ar" (« 12 500 Ar »). Denominations
     * run 100..20000 Ar — a non-decimal currency: no decimal comma, rounded
     * to the nearest ariary. Mirrors the frontend MoneyPipe.
     */
    private String money(BigDecimal amount, String currency) {
        if ("MGA".equalsIgnoreCase(currency) || "ARI".equalsIgnoreCase(currency)) {
            return malagasyDigits(wholeAriary(amount)) + " Ar";
        }
        String digits = amount.toPlainString().replace('.', ',');
        return "EUR".equalsIgnoreCase(currency) ? digits + " €" : digits + " " + currency;
    }

    /**
     * FMG (franc malgache) equivalent of an Ariary amount: exactly ×5, same
     * Malagasy formatting — « 12 500 Ar » ↔ « Soit 62 500 FMG ».
     */
    private String fmg(BigDecimal ariary) {
        return malagasyDigits(wholeAriary(ariary.multiply(BigDecimal.valueOf(5)))) + " FMG";
    }

    /** Ariary banknotes are 100..20000 Ar: whole ariary only (half-up). */
    private BigDecimal wholeAriary(BigDecimal amount) {
        return amount.setScale(0, java.math.RoundingMode.HALF_UP);
    }

    /** Space-grouped thousands, decimal comma, decimals only when fractional. */
    private String malagasyDigits(BigDecimal amount) {
        String plain = amount.toPlainString();
        String whole = plain.split("\\.", 2)[0];
        StringBuilder grouped = new StringBuilder();
        for (int i = 0; i < whole.length(); i++) {
            if (i > 0 && (whole.length() - i) % 3 == 0) grouped.append(' ');
            grouped.append(whole.charAt(i));
        }
        int dot = plain.indexOf('.');
        return dot >= 0 ? grouped + plain.substring(dot).replace('.', ',') : grouped.toString();
    }

    /** WinAnsi-safe cleanup (PDType1Font.HELVETICA cannot render everything). */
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

    private boolean notBlank(String v) { return v != null && !v.isBlank(); }

    private float width(String value, PDFont font, float size) {
        try {
            return font.getStringWidth(value) / 1000f * size;
        } catch (IOException e) {
            return value.length() * size * 0.55f; // conservative fallback
        }
    }

    private float centered(String value, PDFont font, float size) {
        return MARGIN + (PAGE_WIDTH - 2 * MARGIN - width(value, font, size)) / 2f;
    }

    private float right(String value, PDFont font, float size, float rightEdge) {
        return rightEdge - width(value, font, size);
    }

    /** Label left, measured amount right-aligned on the same baseline. */
    private float row(PDPageContentStream out, String label, String amount, float size,
                      boolean emphasized, Color labelColor, Color amountColor, float y)
            throws IOException {
        text(out, label, MARGIN, y, size, emphasized ? bold() : regular(), labelColor);
        text(out, amount, right(amount, bold(), size, PAGE_WIDTH - MARGIN), y, size, bold(), amountColor);
        return y - (emphasized ? LINE + 2f : LINE);
    }

    private float footer(PDPageContentStream out, String line, float y) throws IOException {
        return text(out, line, centered(line, regular(), 6.2f), y, 6.2f, regular(), GRAY);
    }

    private float text(PDPageContentStream out, String value, float x, float y, float size,
                       PDFont font, Color color) throws IOException {
        out.beginText();
        out.setFont(font, size);
        out.setNonStrokingColor(color);
        out.newLineAtOffset(x, y);
        out.showText(value);
        out.endText();
        return y - LINE;
    }

    private float rule(PDPageContentStream out, float y, Color color, float lineWidth)
            throws IOException {
        out.setLineWidth(lineWidth);
        out.setStrokingColor(color);
        out.moveTo(MARGIN, y);
        out.lineTo(PAGE_WIDTH - MARGIN, y);
        out.stroke();
        return y;
    }

    private PDFont bold() {
        return new PDType1Font(Standard14Fonts.FontName.HELVETICA_BOLD);
    }

    private PDFont regular() {
        return new PDType1Font(Standard14Fonts.FontName.HELVETICA);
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
