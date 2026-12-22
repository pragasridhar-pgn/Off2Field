import { getAuditEventsCollection } from "../database/collections.js";
import { isMongoConfigured } from "../config/env.js";
import type { AuditEventDocument } from "../models/auditEvent.model.js";
import {
  SEED_EQUIPMENT_ASSETS,
  GOVERNMENT_FACILITIES,
} from "../../../../shared/constants/equipmentCatalog.js";
import { sanitizeMongoError } from "../utils/sanitize.js";

const memoryAuditLogs: AuditEventDocument[] = [
  {
    id: "AUD-SRV-001",
    timestamp: new Date(Date.now() - 3600000 * 2).toISOString(),
    action: "SYSTEM_START",
    user: "OFF2FIELD Server",
    details: "Backend API Engine & Synchronization Gateway initialized.",
    isOffline: false,
  },
  {
    id: "AUD-SRV-002",
    timestamp: new Date(Date.now() - 1800000).toISOString(),
    action: "CATALOG_LOADED",
    user: "System Admin",
    details: `Loaded ${SEED_EQUIPMENT_ASSETS.length} equipment assets and ${GOVERNMENT_FACILITIES.length} government facilities.`,
    isOffline: false,
  },
];

export async function recordAuditEvent(input: {
  action: string;
  user: string;
  assetId?: string;
  inspectionId?: string;
  details?: string;
  isOffline?: boolean;
  ip?: string;
}): Promise<AuditEventDocument> {
  const entry: AuditEventDocument = {
    id: `AUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    timestamp: new Date().toISOString(),
    action: input.action,
    user: input.user,
    assetId: input.assetId,
    inspectionId: input.inspectionId,
    details: input.details || "",
    isOffline: input.isOffline ?? false,
    ip: input.ip,
  };

  memoryAuditLogs.unshift(entry);
  if (memoryAuditLogs.length > 500) {
    memoryAuditLogs.length = 500;
  }

  if (isMongoConfigured()) {
    try {
      const col = await getAuditEventsCollection();
      await col.insertOne(entry);
    } catch (err) {
      console.warn("[AuditService] MongoDB write skipped:", sanitizeMongoError(err));
    }
  }

  return entry;
}

export async function getAuditEvents(limit = 50): Promise<{ total: number; data: AuditEventDocument[] }> {
  const safeLimit = Math.min(Math.max(limit, 1), 200);
  if (isMongoConfigured()) {
    try {
      const col = await getAuditEventsCollection();
      const [docs, total] = await Promise.all([
        col.find({}).sort({ timestamp: -1 }).limit(safeLimit).toArray(),
        col.countDocuments({}),
      ]);
      if (total > 0) {
        return { total, data: docs };
      }
    } catch (err) {
      console.warn("[AuditService] MongoDB read fallback to memory:", sanitizeMongoError(err));
    }
  }
  return {
    total: memoryAuditLogs.length,
    data: memoryAuditLogs.slice(0, safeLimit),
  };
}

export function getAuditLogCount(): number {
  return memoryAuditLogs.length;
}
