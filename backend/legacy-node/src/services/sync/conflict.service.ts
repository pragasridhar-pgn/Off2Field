import type { ConflictResolutionStrategy } from "../../../../../shared/types/sync.js";

export interface TimestampedRecord {
  id: string;
  updatedAt?: string;
  [key: string]: unknown;
}

export interface ConflictDecision<T extends TimestampedRecord> {
  winner: "LOCAL" | "CLOUD";
  resolved: T;
  conflictDetected: boolean;
}

/**
 * Resolves offline vs. cloud record conflicts deterministically using the chosen strategy.
 * Default strategy is LAST_WRITE_WINS comparing updatedAt ISO timestamps.
 */
export function resolveConflict<T extends TimestampedRecord>(
  local: T,
  cloud: T,
  strategy: ConflictResolutionStrategy = "LAST_WRITE_WINS"
): ConflictDecision<T> {
  const localTime = local.updatedAt ? new Date(local.updatedAt).getTime() : 0;
  const cloudTime = cloud.updatedAt ? new Date(cloud.updatedAt).getTime() : 0;
  const conflictDetected = Boolean(localTime && cloudTime && localTime !== cloudTime);

  if (strategy === "LOCAL_WINS") {
    return { winner: "LOCAL", resolved: local, conflictDetected };
  }
  if (strategy === "CLOUD_WINS") {
    return { winner: "CLOUD", resolved: cloud, conflictDetected };
  }

  // LAST_WRITE_WINS (tie prefers cloud for deterministic convergence)
  if (localTime > cloudTime) {
    return { winner: "LOCAL", resolved: local, conflictDetected };
  }
  return { winner: "CLOUD", resolved: cloud, conflictDetected };
}
