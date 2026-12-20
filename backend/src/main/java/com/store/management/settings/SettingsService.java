package com.store.management.settings;

import com.store.management.common.exception.InvalidRequestException;
import com.store.management.users.User;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.DateTimeException;
import java.time.ZoneId;

/**
 * Store settings (Step 27, Phase 11): singleton row, ADMIN-editable.
 * Validation lives here; the friendly sentinel 'STORE_TIMEZONE' means
 * "defer to the STORE_TIMEZONE environment default".
 */
@Service
public class SettingsService {

    private static final Logger log = LoggerFactory.getLogger(SettingsService.class);

    private final StoreSettingsRepository settingsRepository;
    private final com.store.management.audit.AuditLogService auditLogService;

    public SettingsService(StoreSettingsRepository settingsRepository,
                           com.store.management.audit.AuditLogService auditLogService) {
        this.settingsRepository = settingsRepository;
        this.auditLogService = auditLogService;
    }

    /** The singleton row (seeded by V4); read-mostly, safe everywhere. */
    @Transactional(readOnly = true)
    public StoreSettings get() {
        return settingsRepository.findById(Boolean.TRUE).orElseThrow(() ->
                new IllegalStateException("store_settings row missing — run the migrations."));
    }

    /* ------------------------------ Views ------------------------------- */

    /** ADMIN view: everything, including the report timezone. */
    public record SettingsView(
            String storeName, String address, String phone, String email,
            String currency, String timeZone, String receiptFooter,
            int lowStockThreshold, int maxDiscountPercent,
            java.time.Instant createdAt, java.time.Instant updatedAt) {

        public static SettingsView from(StoreSettings s) {
            return new SettingsView(s.getStoreName(), s.getAddress(), s.getPhone(),
                    s.getEmail(), s.getCurrency(), s.getTimeZone(), s.getReceiptFooter(),
                    s.getLowStockThreshold(), s.getMaxDiscountPercent(),
                    s.getCreatedAt(), s.getUpdatedAt());
        }
    }

    /** Safe configuration for ANY authenticated user — no secrets by design. */
    public record ConfigView(
            String storeName, String address, String phone, String email,
            String currency, String receiptFooter, String timeZone,
            int lowStockThreshold,
            java.time.Instant createdAt, java.time.Instant updatedAt) {

        public static ConfigView from(StoreSettings s) {
            return new ConfigView(s.getStoreName(), s.getAddress(), s.getPhone(),
                    s.getEmail(), s.getCurrency(), s.getReceiptFooter(), s.getTimeZone(),
                    s.getLowStockThreshold(), s.getCreatedAt(), s.getUpdatedAt());
        }
    }

    public record SettingsUpdateRequest(
            @NotBlank @Size(max = 120) String storeName,
            @Size(max = 255) String address,
            @Size(max = 40) String phone,
            @Size(max = 255) String email,
            @NotBlank @Pattern(regexp = "[A-Z]{3}", message = "currency must be a 3-letter ISO code")
            String currency,
            @Size(max = 60) String timeZone,
            @Size(max = 255) String receiptFooter,
            Integer lowStockThreshold,
            Integer maxDiscountPercent) {

        public static SettingsUpdateRequest from(SettingsUpdateRequest r) { return r; }
    }

    /* ------------------------------ Mutate ------------------------------ */

    @Transactional
    public SettingsView update(SettingsUpdateRequest request, User actor) {
        if (request.timeZone() != null && !request.timeZone().isBlank()
                && !"STORE_TIMEZONE".equals(request.timeZone())) {
            try {
                ZoneId.of(request.timeZone());
            } catch (DateTimeException ex) {
                throw new InvalidRequestException("timeZone is not a valid IANA zone: "
                        + request.timeZone());
            }
        }
        StoreSettings settings = get();
        settings.setStoreName(request.storeName().trim());
        settings.setAddress(request.address());
        settings.setPhone(request.phone());
        settings.setEmail(request.email());
        settings.setCurrency(request.currency());
        settings.setTimeZone(request.timeZone() == null || request.timeZone().isBlank()
                ? "STORE_TIMEZONE" : request.timeZone());
        settings.setReceiptFooter(request.receiptFooter());
        if (request.lowStockThreshold() != null) {
            if (request.lowStockThreshold() < 0) {
                throw new InvalidRequestException("lowStockThreshold must be >= 0.");
            }
            settings.setLowStockThreshold(request.lowStockThreshold());
        }
        if (request.maxDiscountPercent() != null) {
            if (request.maxDiscountPercent() < 0 || request.maxDiscountPercent() > 100) {
                throw new InvalidRequestException("maxDiscountPercent must be within 0-100.");
            }
            settings.setMaxDiscountPercent(request.maxDiscountPercent());
        }
        log.info("Settings updated by '{}'", actor.getUsername());
        auditLogService.record(actor, "SETTINGS_UPDATED", "SETTINGS", null,
                "Store settings updated (" + settings.getStoreName() + ")");
        return SettingsView.from(settings);
    }
}
