import { createAdminClient } from "@/lib/supabase/admin";

export interface AuditEvent {
  actorUserId: string;
  action: string;
  entityType: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Records privileged administrative actions into admin_audit_logs.
 * Never pass passwords, tokens, secrets, or sensitive personal data in metadata.
 */
export async function logAdminAction(event: AuditEvent): Promise<void> {
  const admin = createAdminClient();
  const { error } = await admin.from("admin_audit_logs").insert({
    actor_user_id: event.actorUserId,
    action: event.action,
    entity_type: event.entityType,
    entity_id: event.entityId ?? null,
    metadata: event.metadata ?? {},
  });

  if (error) {
    // Log minimally without leaking sensitive payloads.
    console.error("Failed to record admin audit log", {
      action: event.action,
      entityType: event.entityType,
      code: error.code,
    });
  }
}
