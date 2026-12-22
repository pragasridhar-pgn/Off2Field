export type InspectionStatus = "DRAFT" | "SUBMITTED" | "PENDING" | "UNDER REVIEW" | "APPROVED";

export type RecordSyncStatus = "PENDING" | "SYNCED" | "FAILED";

export interface InspectionRecord {
  id: string;
  machine?: string;
  site?: string;
  status: string;
  checklist: unknown;
  notes?: string;
  images?: Array<{ id: string; name: string; dataUrl: string; timestamp: string }>;
  resolved: boolean;
  submittedAt?: string;
  syncStatus: RecordSyncStatus;
  createdAt: string;
  updatedAt: string;
}

export interface FindingRecord {
  id: string;
  inspectionId: string;
  assetId: string;
  title: string;
  severity: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  location?: string;
  evidenceId?: string;
  remark: string;
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED";
  createdAt: string;
  updatedAt?: string;
}

export interface AuditEventRecord {
  id: string;
  timestamp: string;
  action: string;
  user: string;
  assetId?: string;
  inspectionId?: string;
  details?: string;
  isOffline: boolean;
}
