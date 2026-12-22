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

export type ConflictResolutionStrategy = "LOCAL_WINS" | "CLOUD_WINS" | "LAST_WRITE_WINS";
