import type { InspectionRecord } from "../../../../shared/types/inspection.js";

export interface InspectionDocument extends InspectionRecord {
  userId?: string;
  officerId?: string;
  deviceId?: string;
  backedUpAt?: string;
  syncedAt?: string;
  serverSyncStatus?: "SYNCED" | "PENDING" | "FAILED";
}
