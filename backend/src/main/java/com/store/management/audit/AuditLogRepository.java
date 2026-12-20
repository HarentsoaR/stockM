package com.store.management.audit;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.UUID;

public interface AuditLogRepository extends JpaRepository<AuditLog, UUID> {

    /** Most recent first, for the ADMIN audit feed (Step 28). */
    @EntityGraph(attributePaths = {"actor"})
    Page<AuditLog> findAllByOrderByCreatedAtDesc(Pageable pageable);

    /** Indexed-search hit page — same ordering and actor fetch as the feed. */
    @EntityGraph(attributePaths = {"actor"})
    Page<AuditLog> findByIdInOrderByCreatedAtDesc(Collection<UUID> ids, Pageable pageable);

    /**
     * Database fallback when the search index is unavailable: same metadata
     * fields, case-insensitive, still paginated and newest first.
     */
    @EntityGraph(attributePaths = {"actor"})
    @Query("""
            select a from AuditLog a
            where lower(a.action) like lower(concat('%', :q, '%'))
               or lower(a.entityType) like lower(concat('%', :q, '%'))
               or lower(coalesce(a.details, '')) like lower(concat('%', :q, '%'))
               or lower(a.actor.username) like lower(concat('%', :q, '%'))
               or lower(coalesce(a.actor.displayName, '')) like lower(concat('%', :q, '%'))
            order by a.createdAt desc
            """)
    Page<AuditLog> search(@Param("q") String query, Pageable pageable);
}
