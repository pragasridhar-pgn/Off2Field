import {
  SEED_EQUIPMENT_ASSETS,
  getTemplateForEquipmentType,
} from "../../../../../shared/constants/equipmentCatalog.js";
import { isMongoConfigured } from "../../config/env.js";
import {
  getInspectionsCollection,
  getFindingsCollection,
} from "../../database/collections.js";
import type { InspectionDocument } from "../../models/inspection.model.js";
import type { FindingDocument } from "../../models/finding.model.js";
import { sanitizeMongoError } from "../../utils/sanitize.js";
import { AppError } from "../../types/index.js";

const memoryInspectionsStore = new Map<string, InspectionDocument>();
const memoryFindingsStore = new Map<string, FindingDocument>();

export async function listInspections(): Promise<InspectionDocument[]> {
  if (isMongoConfigured()) {
    try {
      const col = await getInspectionsCollection();
      const docs = await col.find({}).sort({ updatedAt: -1 }).limit(500).toArray();
      if (docs.length > 0) return docs;
    } catch (err) {
      console.warn("[InspectionService] MongoDB read fallback:", sanitizeMongoError(err));
    }
  }
  return Array.from(memoryInspectionsStore.values());
}

export async function getInspectionById(id: string): Promise<InspectionDocument | null> {
  if (isMongoConfigured()) {
    try {
      const col = await getInspectionsCollection();
      const doc = await col.findOne({ id });
      if (doc) return doc;
    } catch (err) {
      console.warn("[InspectionService] MongoDB read fallback:", sanitizeMongoError(err));
    }
  }
  return memoryInspectionsStore.get(id) || null;
}

export async function upsertInspection(
  input: Partial<InspectionDocument> & { id?: string }
): Promise<InspectionDocument> {
  const now = new Date().toISOString();
  const id = input.id || `INS-${Date.now()}`;
  const existing = memoryInspectionsStore.get(id);
  const doc: InspectionDocument = {
    id,
    machine: input.machine ?? existing?.machine,
    site: input.site ?? existing?.site,
    status: input.status || existing?.status || "DRAFT",
    checklist: input.checklist ?? existing?.checklist ?? [],
    notes: input.notes ?? existing?.notes ?? "",
    images: input.images ?? existing?.images,
    resolved: input.resolved ?? existing?.resolved ?? false,
    submittedAt: input.submittedAt ?? existing?.submittedAt,
    syncStatus: "SYNCED",
    serverSyncStatus: "SYNCED",
    userId: input.userId ?? existing?.userId,
    officerId: input.officerId ?? existing?.officerId,
    deviceId: input.deviceId ?? existing?.deviceId,
    backedUpAt: input.backedUpAt ?? existing?.backedUpAt,
    syncedAt: now,
    createdAt: input.createdAt || existing?.createdAt || now,
    updatedAt: input.updatedAt || now,
  };

  memoryInspectionsStore.set(id, doc);

  if (isMongoConfigured()) {
    try {
      const col = await getInspectionsCollection();
      await col.updateOne({ id }, { $set: doc }, { upsert: true });
    } catch (err) {
      console.warn("[InspectionService] MongoDB write fallback to memory:", sanitizeMongoError(err));
    }
  }

  return doc;
}

export async function deleteInspectionById(id: string): Promise<boolean> {
  let deleted = memoryInspectionsStore.delete(id);
  if (isMongoConfigured()) {
    try {
      const col = await getInspectionsCollection();
      const res = await col.deleteOne({ id });
      deleted = deleted || res.deletedCount > 0;
    } catch (err) {
      throw new AppError(503, "MONGODB_UNAVAILABLE", sanitizeMongoError(err));
    }
  }
  return deleted;
}

export async function backupInspectionsBatch(
  inspections: Array<Record<string, any>>,
  officerId?: string,
  deviceId?: string
): Promise<{ backedUpCount: number; totalServerStored: number; timestamp: string }> {
  const now = new Date().toISOString();
  let saved = 0;

  for (const insp of inspections) {
    if (insp && insp.id) {
      await upsertInspection({
        ...(insp as Partial<InspectionDocument>),
        id: String(insp.id),
        backedUpAt: now,
        officerId: officerId || "UNKNOWN",
        deviceId: deviceId || "UNKNOWN",
      });
      saved++;
    }
  }

  return {
    backedUpCount: saved,
    totalServerStored: memoryInspectionsStore.size,
    timestamp: now,
  };
}

export function validateInspectionReadings(assetCode: string, readings: Record<string, any>) {
  const asset = SEED_EQUIPMENT_ASSETS.find(
    a => a.assetCode.toUpperCase() === assetCode.toUpperCase()
  );
  if (!asset) {
    return null;
  }

  const template = getTemplateForEquipmentType(asset.equipmentTypeId);
  const warnings: string[] = [];
  const failures: string[] = [];

  for (const sec of template.sections) {
    for (const item of sec.items) {
      const submitted = readings[item.id];
      if (item.required && (submitted === undefined || submitted === null || submitted === "")) {
        failures.push(`Required item '${item.label}' is missing.`);
      }
    }
  }

  return {
    valid: failures.length === 0,
    warnings,
    failures,
    summary: {
      totalChecks: template.sections.reduce((acc, s) => acc + s.items.length, 0),
      status: failures.length > 0 ? "FAIL" : warnings.length > 0 ? "WARNING" : "PASS",
    },
  };
}

export async function listFindings(inspectionId?: string): Promise<FindingDocument[]> {
  if (isMongoConfigured()) {
    try {
      const col = await getFindingsCollection();
      const filter = inspectionId ? { inspectionId } : {};
      const docs = await col.find(filter).sort({ createdAt: -1 }).limit(500).toArray();
      if (docs.length > 0) return docs;
    } catch (err) {
      console.warn("[InspectionService] Findings MongoDB fallback:", sanitizeMongoError(err));
    }
  }
  const all = Array.from(memoryFindingsStore.values());
  return inspectionId ? all.filter(f => f.inspectionId === inspectionId) : all;
}

export async function upsertFinding(input: Partial<FindingDocument> & { inspectionId: string; assetId: string; title: string }): Promise<FindingDocument> {
  const now = new Date().toISOString();
  const id = input.id || `FND-${Date.now()}`;
  const doc: FindingDocument = {
    id,
    inspectionId: input.inspectionId,
    assetId: input.assetId,
    title: input.title,
    severity: input.severity || "MEDIUM",
    location: input.location,
    evidenceId: input.evidenceId,
    remark: input.remark || "",
    status: input.status || "OPEN",
    userId: input.userId,
    createdAt: input.createdAt || now,
    updatedAt: now,
    syncedAt: now,
  };
  memoryFindingsStore.set(id, doc);

  if (isMongoConfigured()) {
    try {
      const col = await getFindingsCollection();
      await col.updateOne({ id }, { $set: doc }, { upsert: true });
    } catch (err) {
      console.warn("[InspectionService] Finding MongoDB write fallback:", sanitizeMongoError(err));
    }
  }
  return doc;
}

export function getBackedUpInspectionsCount(): number {
  return memoryInspectionsStore.size;
}
