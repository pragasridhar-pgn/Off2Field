import type { RecordSyncStatus } from "./inspection";

export interface EvidenceMetadata {
  id: string;
  inspectionId: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  description: string;
  category?: "PHOTO" | "DOCUMENT" | "REPORT";
  syncStatus: RecordSyncStatus;
  mongoFileId?: string;
  mongoImageUrl?: string;
  mongoSyncStatus?: RecordSyncStatus;
  mongoSyncedAt?: string;
  userId?: string;
  location?: unknown;
  createdAt: string;
  updatedAt: string;
  syncedAt?: string;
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
}
