package com.store.management.settings;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EntityListeners;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

import java.time.Instant;

/**
 * Shop configuration (Step 27, Phase 11): one singleton row (PK = TRUE).
 * Editable by ADMIN at runtime — the shop is configured without code
 * changes. NO secret ever lives here (Step 27: secrets stay in `.env`).
 */
@Entity
@Table(name = "store_settings")
@EntityListeners(AuditingEntityListener.class)
public class StoreSettings {

    /** Singleton marker — TRUE is seeded by V4 and never changes. */
    @Id
    @Column(nullable = false)
    private Boolean id = Boolean.TRUE;

    @Column(name = "store_name", nullable = false, length = 120)
    private String storeName = "My Store";

    @Column(length = 255)
    private String address;

    @Column(length = 40)
    private String phone;

    @Column(length = 255)
    private String email;

    @Column(nullable = false, length = 3)
    private String currency = "EUR";

    @Column(name = "time_zone", nullable = false, length = 60)
    private String timeZone = "STORE_TIMEZONE";

    @Column(name = "receipt_footer", length = 255)
    private String receiptFooter;

    @Column(name = "low_stock_threshold", nullable = false)
    private int lowStockThreshold = 5;

    @Column(name = "max_discount_percent", nullable = false)
    private int maxDiscountPercent = 100;

    @Version
    private long version;

    @CreatedDate
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @LastModifiedDate
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public Boolean getId() { return id; }
    public String getStoreName() { return storeName; }
    public void setStoreName(String storeName) { this.storeName = storeName; }
    public String getAddress() { return address; }
    public void setAddress(String address) { this.address = address; }
    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }
    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
    public String getCurrency() { return currency; }
    public void setCurrency(String currency) { this.currency = currency; }
    public String getTimeZone() { return timeZone; }
    public void setTimeZone(String timeZone) { this.timeZone = timeZone; }
    public String getReceiptFooter() { return receiptFooter; }
    public void setReceiptFooter(String receiptFooter) { this.receiptFooter = receiptFooter; }
    public int getLowStockThreshold() { return lowStockThreshold; }
    public void setLowStockThreshold(int lowStockThreshold) { this.lowStockThreshold = lowStockThreshold; }
    public int getMaxDiscountPercent() { return maxDiscountPercent; }
    public void setMaxDiscountPercent(int maxDiscountPercent) { this.maxDiscountPercent = maxDiscountPercent; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
