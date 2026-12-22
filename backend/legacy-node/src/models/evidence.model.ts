import type { EvidenceMetadata } from "../../../../shared/types/evidence.js";

export interface EvidenceMetadataDocument extends EvidenceMetadata {
  dataUrl?: string;
  uploadedAt?: string;
  serverSyncStatus?: "SYNCED" | "PENDING" | "FAILED";
}
