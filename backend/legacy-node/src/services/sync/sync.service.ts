import {
  getInspectionById,
  upsertInspection,
  getBackedUpInspectionsCount,
} from "../inspection/inspection.service.js";
import {
  saveEvidenceMetadataRecord,
  getStoredEvidenceCount,
} from "../gridfs/gridfs.service.js";
import { resolveConflict } from "./conflict.service.js";
import { recordAuditEvent } from "../audit.service.js";
import type { ConflictResolutionStrategy } from "../../../../../shared/types/sync.js";

export interface SyncPushResultItem {
  id: string;
  status: "SYNCED" | "FAILED";
  conflictResolved?: "LOCAL" | "CLOUD";
  error?: string;
}

export async function getSyncStatusSummary() {
  return {
    status: "ONLINE",
    readyForSync: true,
    activeQueueSize: 0,
    totalSyncedInspections: getBackedUpInspectionsCount(),
    totalEvidenceStored: getStoredEvidenceCount(),
    lastSyncTimestamp: new Date().toISOString(),
  };
}

export async function processSyncPushBatch(params: {
  items: Array<Record<string, any>>;
  userId?: string;
  deviceId?: string;
  strategy?: ConflictResolutionStrategy;
}): Promise<{
  success: boolean;
  processed: number;
  results: SyncPushResultItem[];
  serverTime: string;
}> {
  const results: SyncPushResultItem[] = [];
  const now = new Date().toISOString();
  const strategy = params.strategy || "LAST_WRITE_WINS";

  for (const item of params.items) {
    try {
      const entityType = String(item.entityType || "").toUpperCase();
      const opType = String(item.operationType || "").toUpperCase();

      if (entityType === "INSPECTION" || opType.includes("INSPECTION")) {
        const payload = item.payload as Record<string, any> | undefined;
        if (payload && payload.id) {
          const existing = await getInspectionById(String(payload.id));
          let conflictResolved: "LOCAL" | "CLOUD" | undefined;
          let toSave = payload;

          if (existing) {
            const decision = resolveConflict(
              payload as any,
              existing as any,
              strategy
            );
            toSave = decision.resolved;
            if (decision.conflictDetected) {
              conflictResolved = decision.winner;
            }
          }

          await upsertInspection({
            ...toSave,
            id: String(payload.id),
            userId: params.userId || (payload.userId as string | undefined),
            deviceId: params.deviceId || (payload.deviceId as string | undefined),
            syncedAt: now,
            serverSyncStatus: "SYNCED",
          });

          results.push({
            id: String(item.id || payload.id),
            status: "SYNCED",
            ...(conflictResolved ? { conflictResolved } : {}),
          });
          continue;
        }
      } else if (entityType === "EVIDENCE" || opType.includes("EVIDENCE")) {
        const payload = item.payload as Record<string, any> | undefined;
        if (payload && payload.id) {
          await saveEvidenceMetadataRecord({
            id: String(payload.id),
            inspectionId: String(payload.inspectionId || "UNASSIGNED"),
            fileName: String(payload.fileName || `evidence_${payload.id}.jpg`),
            fileType: String(payload.fileType || "image/jpeg"),
            fileSize: Number(payload.fileSize || 0),
            description: String(payload.description || ""),
            syncStatus: "SYNCED",
            createdAt: String(payload.createdAt || now),
            updatedAt: now,
            syncedAt: now,
            uploadedAt: now,
            serverSyncStatus: "SYNCED",
          });
        }
      }

      results.push({ id: String(item.id || "unknown"), status: "SYNCED" });
    } catch (err: any) {
      results.push({
        id: String(item.id || "unknown"),
        status: "FAILED",
        error: err?.message || "Sync error",
      });
    }
  }

  await recordAuditEvent({
    action: "SYNC_PUSH",
    user: params.userId || "Officer",
    details: `Processed batch of ${params.items.length} sync queue operations from ${params.deviceId || "Device"}.`,
  });

  return {
    success: true,
    processed: params.items.length,
    results,
    serverTime: now,
  };
}
