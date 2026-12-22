import type { FindingRecord } from "../../../../shared/types/inspection.js";

export interface FindingDocument extends FindingRecord {
  userId?: string;
  syncedAt?: string;
}
