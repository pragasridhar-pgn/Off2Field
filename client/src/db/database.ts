import Dexie, { type Table } from "dexie";

export type SyncOperationType =
  | "CREATE_INSPECTION"
  | "UPDATE_INSPECTION"
  | "SUBMIT_INSPECTION"
  | "UPDATE_CHECKLIST"
  | "CREATE_EVIDENCE"
  | "UPLOAD_EVIDENCE"
  | "DELETE_EVIDENCE"
  | "CREATE"
  | "UPDATE"
  | "DELETE"
  | "SUBMIT"
  | "RESOLVE_CONFLICT";

export type SyncItemStatus =
  | "PENDING"
  | "PROCESSING"
  | "SYNCING"
  | "SYNCED"
  | "COMPLETED"
  | "FAILED";

export interface SyncQueueItem {
  id: string;
  entityId: string;
  entityName?: string;
  entityType?: "INSPECTION" | "EVIDENCE";
  operationType: SyncOperationType;
  title?: string;
  machine?: string;
  site?: string;
  status: SyncItemStatus;
  retryCount: number;
  lastError?: string;
  payload?: any;
  createdAt: string;
  updatedAt: string;
  syncedAt?: string;
}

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
  syncStatus: "PENDING" | "SYNCED" | "FAILED";
  createdAt: string;
  updatedAt: string;
}

export interface EvidenceRecord {
  id: string;
  inspectionId: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  blob: Blob;
  description: string;
  syncStatus: "PENDING" | "SYNCED" | "FAILED";
  createdAt: string;
  updatedAt: string;
  // Optional aliases and queue fields
  name?: string;
  title?: string;
  category?: "PHOTO" | "DOCUMENT" | "REPORT";
  mimeType?: string;
  size?: number;
  dataUrl?: string;
  queueItemId?: string;
  syncedAt?: string;
  // Optional MongoDB GridFS fields (non-indexed, backwards-compatible)
  mongoFileId?: string;
  mongoImageUrl?: string;
  mongoSyncStatus?: "PENDING" | "SYNCED" | "FAILED";
  mongoSyncedAt?: string;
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

class Off2FieldDatabase extends Dexie {
  inspections!: Table<InspectionRecord, string>;
  syncQueue!: Table<SyncQueueItem, string>;
  evidence!: Table<EvidenceRecord, string>;
  facilities!: Table<any, string>;
  equipmentTypes!: Table<any, string>;
  equipmentAssets!: Table<any, string>;
  inspectionTemplates!: Table<any, string>;
  findings!: Table<FindingRecord, string>;
  auditEvents!: Table<AuditEventRecord, string>;

  constructor() {
    super("Off2FieldDB");

    this.version(1).stores({
      inspections: "id, status, syncStatus, updatedAt",
    });

    this.version(2).stores({
      inspections: "id, status, syncStatus, updatedAt",
      syncQueue: "id, entityId, operationType, status, createdAt, updatedAt",
    });

    this.version(3).stores({
      inspections: "id, status, syncStatus, updatedAt",
      syncQueue: "id, entityId, operationType, status, createdAt, updatedAt",
      evidence: "id, inspectionId, syncStatus, createdAt, updatedAt",
    });

    this.version(4).stores({
      inspections: "id, machine, site, status, syncStatus, updatedAt",
      syncQueue: "id, entityId, operationType, status, createdAt, updatedAt",
      evidence: "id, inspectionId, syncStatus, createdAt, updatedAt",
      facilities: "id, name, division, region, facilityType",
      equipmentTypes: "id, category, name, templateId",
      equipmentAssets: "id, assetCode, equipmentTypeId, facilityId, manufacturer, healthStatus, qrCode",
      inspectionTemplates: "id, equipmentTypeId, category, version",
      findings: "id, inspectionId, assetId, severity, status, createdAt",
      auditEvents: "id, timestamp, action, user, assetId, inspectionId",
    });
  }
}

export const db = new Off2FieldDatabase();

