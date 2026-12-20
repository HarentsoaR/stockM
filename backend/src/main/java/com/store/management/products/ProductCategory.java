package com.store.management.products;

import org.hibernate.search.mapper.pojo.mapping.definition.annotation.FullTextField;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EntityListeners;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import org.hibernate.annotations.UuidGenerator;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

import java.time.Instant;
import java.util.UUID;

/** Master data (Step 9): configurable, never hardcoded into logic. */
@Entity
@Table(name = "product_categories")
@EntityListeners(AuditingEntityListener.class)
public class ProductCategory {

    /** NONE = accessories; CLOTHING = XS…3XL; SHOE = numeric shoe sizes. */
    public enum SizeSystem { NONE, CLOTHING, SHOE }

    @Id
    @UuidGenerator
    private UUID id;

    @Column(nullable = false, length = 60)
    @FullTextField
    private String code;

    @Column(nullable = false, length = 100)
    @FullTextField
    private String name;

    @Column(length = 255)
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(name = "size_system", nullable = false, length = 20)
    private SizeSystem sizeSystem;

    @Column(name = "allows_color", nullable = false)
    private boolean allowsColor = true;

    @Column(nullable = false)
    private boolean isActive = true;

    @Column(name = "sort_order")
    private Short sortOrder;

    @Version
    private long version;

    @CreatedDate
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @LastModifiedDate
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public UUID getId() { return id; }
    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public SizeSystem getSizeSystem() { return sizeSystem; }
    public void setSizeSystem(SizeSystem sizeSystem) { this.sizeSystem = sizeSystem; }
    public boolean isAllowsColor() { return allowsColor; }
    public void setAllowsColor(boolean allowsColor) { this.allowsColor = allowsColor; }
    public boolean isActive() { return isActive; }
    public void setActive(boolean active) { isActive = active; }
    public Short getSortOrder() { return sortOrder; }
    public void setSortOrder(Short sortOrder) { this.sortOrder = sortOrder; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
