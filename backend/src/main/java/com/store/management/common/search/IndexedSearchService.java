package com.store.management.common.search;

import jakarta.persistence.EntityManager;
import org.hibernate.search.mapper.orm.Search;
import org.hibernate.search.mapper.orm.session.SearchSession;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

/**
 * Fast indexed metadata search backed by Hibernate Search.
 *
 * <p>The Lucene backend is embedded in the application (zero external
 * dependency, used by default and in tests); the Elasticsearch backend is
 * selected with {@code SEARCH_BACKEND=elasticsearch} when a cluster is
 * available (see {@code deployment/docker-compose.yml}). Both backends share
 * the same entity mapping and query code.
 *
 * <p>Queries are tokenised on any non-alphanumeric character and every token
 * must match at least one of the configured metadata fields with a wildcard,
 * so "ref-001" matches "REF-001", "chemise" matches "Chemise oversize", and
 * multiple words narrow the result set (AND semantics).
 *
 * <p>Robustness contract: when the index is unavailable or a query fails, the
 * service logs a warning and returns {@code null}; callers then fall back to
 * the historical database LIKE search. Search never breaks a business screen.
 */
@Service
public class IndexedSearchService {

    private static final Logger log = LoggerFactory.getLogger(IndexedSearchService.class);

    /** Hard ceiling per search; listings paginate in the database afterwards. */
    private static final int MAX_HITS = 5_000;
    /** Limits pathological input (a pasted paragraph) to a sane query. */
    private static final int MAX_TOKENS = 8;

    private final EntityManager entityManager;

    public IndexedSearchService(EntityManager entityManager) {
        this.entityManager = entityManager;
    }

    /**
     * Returns the ids of entities matching every token of {@code query}
     * across {@code fields}, or {@code null} when the caller must fall back
     * to the database (index unavailable, blank/unsupported query, error).
     */
    public <T> Set<UUID> matchingIds(Class<T> type, String query, List<String> fields) {
        if (query == null || query.isBlank()) {
            return null;
        }
        List<String> tokens = tokenize(query);
        if (tokens.isEmpty()) {
            return null;
        }
        String[] fieldArray = fields.toArray(String[]::new);
        try {
            SearchSession session = Search.session(entityManager);
            List<Object> hits = session.search(type)
                    .select(f -> f.id())
                    .where(f -> f.bool(scope -> {
                        for (String token : tokens) {
                            String pattern = "*" + token + "*";
                            scope.must(m -> m.wildcard().fields(fieldArray).matching(pattern));
                        }
                    }))
                    .fetchHits(0, MAX_HITS);
            Set<UUID> ids = new HashSet<>(Math.max(16, hits.size() * 2));
            for (Object hit : hits) {
                if (hit instanceof UUID uuid) {
                    ids.add(uuid);
                } else if (hit != null) {
                    try {
                        ids.add(UUID.fromString(hit.toString()));
                    } catch (IllegalArgumentException ignored) {
                        // Unexpected id shape — skip rather than break the search.
                    }
                }
            }
            return ids;
        } catch (RuntimeException e) {
            log.warn("Indexed search failed for {} [{}] — falling back to database search: {}",
                    type.getSimpleName(), query, e.toString());
            return null;
        }
    }

    /**
     * Splits a user query into lowercase alphanumeric tokens. Hyphens,
     * slashes, underscores and punctuation all separate tokens so references
     * such as "REF-001" or "TS/2026" match however the user types them.
     */
    static List<String> tokenize(String query) {
        return java.util.Arrays.stream(
                        query.toLowerCase(Locale.ROOT).split("[^\\p{L}\\p{N}]+"))
                .filter(token -> !token.isEmpty())
                .distinct()
                .limit(MAX_TOKENS)
                .toList();
    }
}
