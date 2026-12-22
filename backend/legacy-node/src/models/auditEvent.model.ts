export interface AuditEventDocument {
  id: string;
  timestamp: string;
  action: string;
  user: string;
  assetId?: string;
  inspectionId?: string;
  details?: string;
  isOffline?: boolean;
  ip?: string;
}
