package com.componentlibrary.account;

import com.componentlibrary.entity.AuditLog;
import com.componentlibrary.repository.AuditLogRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Writes the audit trail (table audit_logs, plus one line in the "devlayers.audit" log). Entries are
 * append-only and never contain passwords, tokens, cookies or other secrets: callers pass short, fixed phrases.
 */
@Service
public class AuditLogService {

    private static final Logger log = LoggerFactory.getLogger("devlayers.audit");
    private static final int MAX_DETAILS = 2000;

    private final AuditLogRepository repository;

    public AuditLogService(AuditLogRepository repository) {
        this.repository = repository;
    }

    /** Joins the caller's transaction, so the entry exists if and only if the action it describes was committed. */
    @Transactional(propagation = Propagation.REQUIRED)
    public void record(Long actorUserId, String action, String entityType, String entityId, String details) {
        repository.save(new AuditLog(actorUserId, action, entityType, entityId, clip(details)));
        log.info("audit action={} actor={} entity={}:{}", action, actorUserId, entityType, entityId);
    }

    /**
     * Own transaction: for events that must be kept even though the surrounding request fails or is refused
     * (a failed sign-in, a blocked sign-in).
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void recordIndependently(Long actorUserId, String action, String entityType, String entityId, String details) {
        repository.save(new AuditLog(actorUserId, action, entityType, entityId, clip(details)));
        log.info("audit action={} actor={} entity={}:{}", action, actorUserId, entityType, entityId);
    }

    private static String clip(String details) {
        if (details == null || details.isBlank()) {
            return null;
        }
        return details.length() > MAX_DETAILS ? details.substring(0, MAX_DETAILS) : details;
    }
}
