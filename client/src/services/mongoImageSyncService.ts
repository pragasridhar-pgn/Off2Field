import { getAllEvidence, getEvidence, updateEvidence } from "../db/evidenceStorage";
import { getOnlineStatus } from "../utils/networkStatus";
import {
  getMongoStatus,
  uploadEvidenceImageToMongo,
  deleteEvidenceImageFromMongo,
} from "./apiService";

export interface MongoSingleSyncResult {
  success: boolean;
  skipped?: boolean;
  unconfigured?: boolean;
  fileId?: string;
  url?: string;
  error?: string;
}

export interface MongoBatchSyncResult {
  configured: boolean;
  connected: boolean;
  uploaded: number;
  failed: number;
  skipped: number;
  message: string;
}

/**
 * Uploads a single Dexie evidence Blob to the backend MongoDB GridFS bucket ("inspectionImages").
 * Non-destructive: preserves the local Blob and any existing Firebase download URL.
 */
export async function syncSingleEvidenceToMongo(
  evidenceId: string,
  userId?: string
): Promise<MongoSingleSyncResult> {
  if (!getOnlineStatus()) {
    return { success: false, skipped: true, error: "Device is offline." };
  }

  const record = await getEvidence(evidenceId);
  if (!record) {
    return { success: false, skipped: true, error: `Evidence ${evidenceId} not found in Dexie.` };
  }

  if (record.mongoSyncStatus === "SYNCED" && record.mongoFileId && record.mongoImageUrl) {
    return {
      success: true,
      skipped: true,
      fileId: record.mongoFileId,
      url: record.mongoImageUrl,
    };
  }

  if (!record.blob || record.blob.size === 0) {
    return {
      success: false,
      skipped: true,
      error: "No local image Blob available to upload.",
    };
  }

  const result = await uploadEvidenceImageToMongo({
    evidenceId: record.id,
    inspectionId: record.inspectionId,
    blob: record.blob,
    fileName: record.fileName || record.name || `${record.id}.jpg`,
    fileType: record.fileType || record.mimeType || record.blob.type || "image/jpeg",
    description: record.description || record.title || "",
    category: record.category || "PHOTO",
    userId,
  });

  if (result.success && result.fileId && result.url) {
    const now = result.uploadedAt || new Date().toISOString();
    await updateEvidence(record.id, {
      mongoFileId: result.fileId,
      mongoImageUrl: result.url,
      mongoSyncStatus: "SYNCED",
      mongoSyncedAt: now,
      // Only fill dataUrl if missing so Firebase Storage URLs are never overwritten
      ...(record.dataUrl ? {} : { dataUrl: result.url }),
    });

    return {
      success: true,
      fileId: result.fileId,
      url: result.url,
    };
  }

  if (result.errorCode === "MONGODB_NOT_CONFIGURED") {
    return {
      success: false,
      unconfigured: true,
      error: result.error || "MongoDB Atlas is not configured yet.",
    };
  }

  await updateEvidence(record.id, {
    mongoSyncStatus: "FAILED",
  });

  return {
    success: false,
    error: result.error || "Failed to upload evidence image to MongoDB GridFS.",
  };
}

/**
 * Syncs all local Dexie evidence items with non-empty image Blobs that have not yet been
 * stored in MongoDB GridFS ("inspectionImages"). Safely exits early when offline or unconfigured.
 */
export async function syncPendingEvidenceToMongo(
  userId?: string
): Promise<MongoBatchSyncResult> {
  if (!getOnlineStatus()) {
    return {
      configured: false,
      connected: false,
      uploaded: 0,
      failed: 0,
      skipped: 0,
      message: "Offline — evidence remains safely queued in Dexie.",
    };
  }

  const status = await getMongoStatus();
  if (!status || !status.configured) {
    return {
      configured: false,
      connected: false,
      uploaded: 0,
      failed: 0,
      skipped: 0,
      message: status?.message || "MongoDB Atlas not configured yet in server/.env.",
    };
  }

  if (!status.connected) {
    return {
      configured: true,
      connected: false,
      uploaded: 0,
      failed: 0,
      skipped: 0,
      message: status.error || "MongoDB Atlas is temporarily unreachable.",
    };
  }

  const allEvidence = await getAllEvidence();
  const candidates = allEvidence.filter(
    ev => ev.blob && ev.blob.size > 0 && ev.mongoSyncStatus !== "SYNCED"
  );

  if (candidates.length === 0) {
    return {
      configured: true,
      connected: true,
      uploaded: 0,
      failed: 0,
      skipped: allEvidence.length,
      message: "All local evidence images are already synced to MongoDB GridFS.",
    };
  }

  let uploaded = 0;
  let failed = 0;
  let skipped = 0;

  for (const ev of candidates) {
    const res = await syncSingleEvidenceToMongo(ev.id, userId);
    if (res.success && !res.skipped) {
      uploaded++;
    } else if (res.skipped || res.unconfigured) {
      skipped++;
    } else {
      failed++;
    }
  }

  return {
    configured: true,
    connected: true,
    uploaded,
    failed,
    skipped,
    message: `MongoDB GridFS sync: ${uploaded} uploaded, ${failed} failed, ${skipped} skipped.`,
  };
}

/**
 * Deletes an evidence image from MongoDB GridFS when removed locally while online.
 */
export async function removeEvidenceFromMongo(evidenceId: string): Promise<boolean> {
  if (!getOnlineStatus()) return false;
  return await deleteEvidenceImageFromMongo(evidenceId);
}
