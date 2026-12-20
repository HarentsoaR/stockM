package com.store.management.common.search;

import com.store.management.audit.AuditLog;
import com.store.management.products.Product;
import com.store.management.products.ProductVariant;
import com.store.management.sales.Sale;
import com.store.management.users.User;
import jakarta.persistence.EntityManagerFactory;
import org.hibernate.search.mapper.orm.Search;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Builds/refreshes the search index from the database once the application
 * is ready. This covers rows created before the index existed (existing
 * installations, seed data, a brand-new Elasticsearch container) and keeps
 * the local Lucene directory in sync after a restart.
 *
 * <p>The mass indexer is best-effort: a search-index failure must never
 * prevent the store from opening (queries then transparently fall back to
 * SQL LIKE search via {@link IndexedSearchService}).
 */
@Component
public class SearchIndexInitializer {

    private static final Logger log = LoggerFactory.getLogger(SearchIndexInitializer.class);

    private static final List<Class<?>> INDEXED_TYPES = List.of(
            Product.class, ProductVariant.class, Sale.class, User.class, AuditLog.class);

    private final EntityManagerFactory entityManagerFactory;
    private final boolean reindexOnStartup;

    public SearchIndexInitializer(EntityManagerFactory entityManagerFactory,
                                  @Value("${app.search.reindex-on-startup:true}") boolean reindexOnStartup) {
        this.entityManagerFactory = entityManagerFactory;
        this.reindexOnStartup = reindexOnStartup;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void reindexOnStartup() {
        if (!reindexOnStartup) {
            return;
        }
        long start = System.currentTimeMillis();
        try {
            Search.mapping(entityManagerFactory)
                    .scope(INDEXED_TYPES)
                    .massIndexer()
                    .startAndWait();
            log.info("Search index refreshed for {} entity types in {} ms",
                    INDEXED_TYPES.size(), System.currentTimeMillis() - start);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            log.warn("Search index refresh interrupted — database search fallback stays available");
        } catch (Exception e) {
            log.warn("Search index refresh failed — database search fallback stays available: {}", e.toString());
        }
    }
}
