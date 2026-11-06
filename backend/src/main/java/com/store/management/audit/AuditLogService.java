package com.store.management.audit;

import com.store.management.common.pagination.PageResponse;
import com.store.management.users.User;
import com.store.management.users.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Audit trail of sensitive actions (Steps 26 + 28). Every call is INSERT-only:
 * no update, no delete — both here and in the DB. Recording joins the caller's
 * transaction, so an audit entry and the action it describes commit atomically
 * (an entry never exists for an operation that failed, and vice versa).
 */
@Service
public class AuditLogService {

    private static final Logger log = LoggerFactory.getLogger(AuditLogService.class);

    private final AuditLogRepository auditRepository;
    private final UserRepository userRepository;

    public AuditLogService(AuditLogRepository auditRepository, UserRepository userRepository) {
        this.auditRepository = auditRepository;
        this.userRepository = userRepository;
    }

    /* ------------------------------ Records ------------------------------ */

    public record AuditLogView(
            java.util.UUID id, String actorName, String action, String entityType,
            java.util.UUID entityId, String details, java.time.Instant createdAt) {

        public static AuditLogView from(AuditLog a) {
            String name = a.getActor().getDisplayName() != null
                    ? a.getActor().getDisplayName() : a.getActor().getUsername();
            return new AuditLogView(a.getId(), name, a.getAction(), a.getEntityType(),
                    a.getEntityId(), a.getDetails(), a.getCreatedAt());
        }
    }

    /* ------------------------------ Write -------------------------------- */

    /**
     * Records one sensitive action. Runs in a NEW transaction only when the
     * caller has none (defensive); inside a business transaction it joins it,
     * keeping action + audit atomic.
     */
    @Transactional(propagation = Propagation.REQUIRED)
    public void record(User actor, String action, String entityType,
                       java.util.UUID entityId, String details) {
        AuditLog entry = new AuditLog();
        entry.setActor(userRepository.getReferenceById(actor.getId()));
        entry.setAction(action);
        entry.setEntityType(entityType);
        entry.setEntityId(entityId);
        entry.setDetails(details);
        auditRepository.save(entry);
        log.info("Audit: {} '{}' on {} {} by '{}'", action, details, entityType,
                entityId, actor.getUsername());
    }

    /* ------------------------------ Read --------------------------------- */

    /** ADMIN-only feed (Step 28), newest first. */
    @Transactional(readOnly = true)
    public PageResponse<AuditLogView> page(Pageable pageable) {
        Page<AuditLog> page = auditRepository.findAllByOrderByCreatedAtDesc(pageable);
        return PageResponse.from(page, AuditLogView::from);
    }
}
