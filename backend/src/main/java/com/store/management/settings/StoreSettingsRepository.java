package com.store.management.settings;

import org.springframework.data.jpa.repository.JpaRepository;

/** Singleton table — find() always returns the seeded row. */
public interface StoreSettingsRepository extends JpaRepository<StoreSettings, Boolean> {
}
