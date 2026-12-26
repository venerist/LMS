import type { AttemptStatus } from "../../types/database";

/**
 * Computes remaining seconds from server-authoritative timestamps.
 * Never trust browser local clock without anchoring to server_time.
 */
export function getRemainingSeconds(expiresAtIso: string, serverNowIso: string): number {
  const expiresMs = Date.parse(expiresAtIso);
  const nowMs = Date.parse(serverNowIso);
  if (!Number.isFinite(expiresMs) || !Number.isFinite(nowMs)) return 0;
  return Math.max(0, Math.floor((expiresMs - nowMs) / 1000));
}

export function isAttemptExpired(expiresAtIso: string, serverNowIso: string): boolean {
  return getRemainingSeconds(expiresAtIso, serverNowIso) <= 0;
}

export function canTransitionAttemptStatus(
  from: AttemptStatus,
  to: AttemptStatus
): boolean {
  if (from === to) return true; // idempotent finalization
  return from === "in_progress" && (to === "submitted" || to === "expired");
}
