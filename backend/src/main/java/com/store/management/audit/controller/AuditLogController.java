package com.store.management.audit.controller;

import com.store.management.audit.AuditLogService;
import com.store.management.common.pagination.PageUtils;
import com.store.management.common.pagination.PageResponse;
import com.store.management.audit.AuditLogService.AuditLogView;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.data.domain.Pageable;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * ADMIN audit feed (Step 28): recent sensitive actions, most recent first.
 */
@RestController
@RequestMapping("/api/v1/audit-log")
@Tag(name = "audit", description = "Audit trail of sensitive actions (ADMIN)")
@SecurityRequirement(name = "sessionCookie")
public class AuditLogController {

    private final AuditLogService auditLogService;

    public AuditLogController(AuditLogService auditLogService) {
        this.auditLogService = auditLogService;
    }

    @Operation(summary = "Recent audit entries (ADMIN only, newest first)")
    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    public PageResponse<AuditLogView> list(Pageable pageable,
                                           @RequestParam(required = false) String search) {
        return auditLogService.page(PageUtils.sanitize(pageable), search);
    }
}
