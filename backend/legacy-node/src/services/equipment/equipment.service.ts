import {
  SEED_EQUIPMENT_ASSETS,
  GOVERNMENT_FACILITIES,
  EQUIPMENT_INSPECTION_TEMPLATES,
  getTemplateForEquipmentType,
} from "../../../../../shared/constants/equipmentCatalog.js";
import { isMongoConfigured } from "../../config/env.js";
import { getEquipmentCollection } from "../../database/collections.js";
import type { EquipmentDocument } from "../../models/equipment.model.js";
import { sanitizeMongoError } from "../../utils/sanitize.js";
import { AppError } from "../../types/index.js";

const memoryEquipmentStore = new Map<string, EquipmentDocument>(
  SEED_EQUIPMENT_ASSETS.map(a => [a.id, { ...a }])
);

export async function listEquipment(filters?: {
  category?: string;
  facilityId?: string;
  search?: string;
}): Promise<EquipmentDocument[]> {
  let results: EquipmentDocument[];

  if (isMongoConfigured()) {
    try {
      const col = await getEquipmentCollection();
      const count = await col.countDocuments({});
      if (count > 0) {
        results = await col.find({}).limit(500).toArray();
      } else {
        results = Array.from(memoryEquipmentStore.values());
      }
    } catch (err) {
      console.warn("[EquipmentService] MongoDB read fallback:", sanitizeMongoError(err));
      results = Array.from(memoryEquipmentStore.values());
    }
  } else {
    results = Array.from(memoryEquipmentStore.values());
  }

  if (filters?.facilityId) {
    results = results.filter(a => a.facilityId === filters.facilityId);
  }
  if (filters?.category && filters.category !== "All") {
    const cat = filters.category.toLowerCase();
    results = results.filter(a => a.category.toLowerCase() === cat);
  }
  if (filters?.search) {
    const q = filters.search.toLowerCase().trim();
    results = results.filter(
      a =>
        a.assetCode.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        (a.serialNumber || "").toLowerCase().includes(q) ||
        (a.manufacturer || "").toLowerCase().includes(q) ||
        (a.locationName || "").toLowerCase().includes(q)
    );
  }

  return results;
}

export async function getEquipmentByCodeOrId(codeOrId: string) {
  const normalized = codeOrId.toUpperCase();
  const all = await listEquipment();
  const asset = all.find(
    a => a.assetCode.toUpperCase() === normalized || a.id.toUpperCase() === normalized
  );
  if (!asset) return null;

  const facility = GOVERNMENT_FACILITIES.find(f => f.id === asset.facilityId);
  const template = getTemplateForEquipmentType(asset.equipmentTypeId);
  return { ...asset, facility, template };
}

export async function upsertEquipment(input: Partial<EquipmentDocument> & { assetCode: string; name: string }): Promise<EquipmentDocument> {
  const now = new Date().toISOString();
  const id = input.id || `EQP-${input.assetCode.toUpperCase()}`;
  const doc: EquipmentDocument = {
    ...(memoryEquipmentStore.get(id) || ({} as EquipmentDocument)),
    ...input,
    id,
    createdAt: input.createdAt || now,
    updatedAt: now,
  } as EquipmentDocument;

  memoryEquipmentStore.set(id, doc);

  if (isMongoConfigured()) {
    try {
      const col = await getEquipmentCollection();
      await col.updateOne({ id }, { $set: doc }, { upsert: true });
    } catch (err) {
      throw new AppError(503, "MONGODB_UNAVAILABLE", sanitizeMongoError(err));
    }
  }
  return doc;
}

export async function deleteEquipmentById(idOrCode: string): Promise<boolean> {
  const normalized = idOrCode.toUpperCase();
  let deleted = false;
  for (const [key, val] of Array.from(memoryEquipmentStore.entries())) {
    if (key.toUpperCase() === normalized || val.assetCode.toUpperCase() === normalized) {
      memoryEquipmentStore.delete(key);
      deleted = true;
    }
  }
  if (isMongoConfigured()) {
    const col = await getEquipmentCollection();
    const res = await col.deleteOne({
      $or: [{ id: idOrCode }, { assetCode: normalized }],
    });
    deleted = deleted || res.deletedCount > 0;
  }
  return deleted;
}

export function listFacilities() {
  return GOVERNMENT_FACILITIES;
}

export function listTemplates() {
  return EQUIPMENT_INSPECTION_TEMPLATES;
}

export function getTemplateByEquipmentType(equipmentTypeId: string) {
  return getTemplateForEquipmentType(equipmentTypeId);
}
