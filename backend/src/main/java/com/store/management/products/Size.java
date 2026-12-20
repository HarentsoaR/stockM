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

/** One size option; the system (CLOTHING / SHOE) selects the applicable table. */
@Entity
@Table(name = "sizes")
@EntityListeners(AuditingEntityListener.class)
public class Size {

    @Id
    @UuidGenerator
    private UUID id;

    @Enumerated(EnumType.STRING)
    @Column(name = "system_code", nullable = false, length = 20)
    private ProductCategory.SizeSystem system;

    @Column(nullable = false, length = 40)
    @FullTextField
    private String label;

    @Column(name = "sort_order")
    private Short sortOrder;

    @Column(nullable = false)
    private boolean isActive = true;

    @Version
    private long version;

    @CreatedDate
    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @LastModifiedDate
    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    public UUID getId() { return id; }
    /** Setter reserved for tests; JPA generates the value normally. */
    public void setId(UUID id) { this.id = id; }
    public ProductCategory.SizeSystem getSystem() { return system; }
    public void setSystem(ProductCategory.SizeSystem system) { this.system = system; }
    public String getLabel() { return label; }
    public void setLabel(String label) { this.label = label; }
    public Short getSortOrder() { return sortOrder; }
    public void setSortOrder(Short sortOrder) { this.sortOrder = sortOrder; }
    public boolean isActive() { return isActive; }
    public void setActive(boolean active) { isActive = active; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
