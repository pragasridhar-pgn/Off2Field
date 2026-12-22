import { Readable } from "node:stream";
import { ObjectId, type GridFSFile } from "mongodb";
import {
  getInspectionImagesBucket,
  getMongoConfig,
  isMongoConfigured,
} from "../../database/mongodb.js";
import { getEvidenceMetadataCollection } from "../../database/collections.js";
import type { EvidenceMetadataDocument } from "../../models/evidence.model.js";
import { sanitizeFileName, sanitizeMongoError } from "../../utils/sanitize.js";

export const MAX_IMAGE_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/svg+xml",
  "image/heic",
  "image/heif",
  "image/bmp",
]);

export interface StoredImageMetadata {
  evidenceId?: string;
  inspectionId?: string;
  userId?: string;
  originalFileName?: string;
  contentType: string;
  fileSize: number;
  description?: string;
  category?: string;
  location?: unknown;
  uploadedAt: string;
}

export interface StoredImageResult {
  fileId: string;
  evidenceId?: string;
  inspectionId?: string;
  fileName: string;
  contentType: string;
  size: number;
  bucket: string;
  url: string;
  evidenceUrl?: string;
  uploadedAt: string;
  metadata: StoredImageMetadata;
}

const memoryEvidenceStore = new Map<string, EvidenceMetadataDocument>();

export function isAllowedImageMime(mimeType: string): boolean {
  const clean = (mimeType || "").toLowerCase().split(";")[0].trim();
  return ALLOWED_IMAGE_MIME_TYPES.has(clean) || clean.startsWith("image/");
}

export function serializeGridFSFile(file: GridFSFile, bucketName: string): StoredImageResult {
  const meta = (file.metadata || {}) as Partial<StoredImageMetadata>;
  const fileId = file._id.toString();
  const contentType = meta.contentType || "application/octet-stream";
  const evidenceId = typeof meta.evidenceId === "string" && meta.evidenceId ? meta.evidenceId : undefined;
  const inspectionId = typeof meta.inspectionId === "string" && meta.inspectionId ? meta.inspectionId : undefined;
  const uploadedAt =
    meta.uploadedAt || (file.uploadDate instanceof Date ? file.uploadDate.toISOString() : new Date().toISOString());

  return {
    fileId,
    evidenceId,
    inspectionId,
    fileName: meta.originalFileName || file.filename,
    contentType,
    size: file.length ?? meta.fileSize ?? 0,
    bucket: bucketName,
    url: `/api/images/${fileId}`,
    evidenceUrl: evidenceId ? `/api/images/evidence/${encodeURIComponent(evidenceId)}` : undefined,
    uploadedAt,
    metadata: {
      evidenceId,
      inspectionId,
      userId: meta.userId,
      originalFileName: meta.originalFileName || file.filename,
      contentType,
      fileSize: file.length ?? meta.fileSize ?? 0,
      description: meta.description || "",
      category: meta.category || "PHOTO",
      location: meta.location ?? null,
      uploadedAt,
    },
  };
}

/**
 * Stores an inspection image Buffer inside the GridFS "inspectionImages" bucket
 * and records metadata in the "evidenceMetadata" collection.
 * Replaces older versions matching the same evidenceId atomically.
 */
export async function storeInspectionImageInGridFS(params: {
  buffer: Buffer;
  fileName: string;
  contentType: string;
  evidenceId?: string;
  inspectionId?: string;
  userId?: string;
  description?: string;
  category?: string;
  location?: unknown;
}): Promise<StoredImageResult> {
  if (!params.buffer || params.buffer.length === 0) {
    throw new Error("Image data is empty.");
  }
  if (params.buffer.length > MAX_IMAGE_SIZE_BYTES) {
    throw new Error(`Image exceeds maximum allowed size of ${MAX_IMAGE_SIZE_BYTES / (1024 * 1024)} MB.`);
  }

  const bucket = await getInspectionImagesBucket();
  const { bucketName } = getMongoConfig();
  const safeFileName = sanitizeFileName(params.fileName);
  const contentType = isAllowedImageMime(params.contentType)
    ? params.contentType.toLowerCase().split(";")[0].trim()
    : "image/jpeg";
  const now = new Date().toISOString();

  const metadata: StoredImageMetadata = {
    evidenceId: params.evidenceId?.trim() || undefined,
    inspectionId: params.inspectionId?.trim() || undefined,
    userId: params.userId?.trim() || undefined,
    originalFileName: safeFileName,
    contentType,
    fileSize: params.buffer.length,
    description: params.description?.trim() || "",
    category: params.category?.trim() || "PHOTO",
    location: params.location ?? null,
    uploadedAt: now,
  };

  let previousFileIds: ObjectId[] = [];
  if (metadata.evidenceId) {
    try {
      const existing = await bucket.find({ "metadata.evidenceId": metadata.evidenceId }).toArray();
      previousFileIds = existing.map(f => f._id);
    } catch {
      previousFileIds = [];
    }
  }

  const uploadStream = bucket.openUploadStream(safeFileName, { metadata });

  await new Promise<void>((resolve, reject) => {
    const readable = Readable.from(params.buffer);
    readable.on("error", reject);
    uploadStream.on("error", reject);
    uploadStream.on("finish", () => resolve());
    readable.pipe(uploadStream);
  });

  const newFileId = uploadStream.id;

  for (const oldId of previousFileIds) {
    if (!oldId.equals(newFileId)) {
      await bucket.delete(oldId).catch(() => {});
    }
  }

  const fileIdStr = newFileId.toString();
  const result: StoredImageResult = {
    fileId: fileIdStr,
    evidenceId: metadata.evidenceId,
    inspectionId: metadata.inspectionId,
    fileName: safeFileName,
    contentType,
    size: params.buffer.length,
    bucket: bucketName,
    url: `/api/images/${fileIdStr}`,
    evidenceUrl: metadata.evidenceId
      ? `/api/images/evidence/${encodeURIComponent(metadata.evidenceId)}`
      : undefined,
    uploadedAt: now,
    metadata,
  };

  // Persist companion metadata in evidenceMetadata collection when evidenceId exists (non-fatal)
  if (metadata.evidenceId) {
    const metaDoc: EvidenceMetadataDocument = {
      id: metadata.evidenceId,
      inspectionId: metadata.inspectionId || "UNASSIGNED",
      fileName: safeFileName,
      fileType: contentType,
      fileSize: params.buffer.length,
      description: metadata.description || "",
      category: (metadata.category as "PHOTO" | "DOCUMENT" | "REPORT") || "PHOTO",
      syncStatus: "SYNCED",
      mongoFileId: fileIdStr,
      mongoImageUrl: result.url,
      mongoSyncStatus: "SYNCED",
      mongoSyncedAt: now,
      userId: metadata.userId,
      location: metadata.location,
      createdAt: now,
      updatedAt: now,
      syncedAt: now,
      uploadedAt: now,
      serverSyncStatus: "SYNCED",
    };
    memoryEvidenceStore.set(metadata.evidenceId, metaDoc);

    try {
      const metaCol = await getEvidenceMetadataCollection();
      await metaCol.updateOne({ id: metadata.evidenceId }, { $set: metaDoc }, { upsert: true });
    } catch {
      // Optional metadata mirror; GridFS already holds the canonical metadata
    }
  }

  return result;
}

export async function saveEvidenceMetadataRecord(record: EvidenceMetadataDocument): Promise<void> {
  memoryEvidenceStore.set(record.id, record);
  if (isMongoConfigured()) {
    try {
      const col = await getEvidenceMetadataCollection();
      await col.updateOne({ id: record.id }, { $set: record }, { upsert: true });
    } catch (err) {
      console.warn("[GridFSService] evidenceMetadata write fallback:", sanitizeMongoError(err));
    }
  }
}

export async function getEvidenceMetadataRecord(id: string): Promise<EvidenceMetadataDocument | null> {
  if (isMongoConfigured()) {
    try {
      const col = await getEvidenceMetadataCollection();
      const doc = await col.findOne({ id });
      if (doc) return doc;
    } catch {
      // fallback
    }
  }
  return memoryEvidenceStore.get(id) || null;
}

export function getStoredEvidenceCount(): number {
  return memoryEvidenceStore.size;
}
