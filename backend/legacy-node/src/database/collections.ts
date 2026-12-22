import type { Collection } from "mongodb";
import { getMongoDb } from "./mongodb.js";
import type { UserDocument } from "../models/user.model.js";
import type { EquipmentDocument } from "../models/equipment.model.js";
import type { InspectionDocument } from "../models/inspection.model.js";
import type { FindingDocument } from "../models/finding.model.js";
import type { EvidenceMetadataDocument } from "../models/evidence.model.js";
import type { AuditEventDocument } from "../models/auditEvent.model.js";

export const COLLECTION_NAMES = {
  users: "users",
  equipment: "equipment",
  inspections: "inspections",
  findings: "findings",
  evidenceMetadata: "evidenceMetadata",
  auditEvents: "auditEvents",
} as const;

export async function getUsersCollection(): Promise<Collection<UserDocument>> {
  const db = await getMongoDb();
  return db.collection<UserDocument>(COLLECTION_NAMES.users);
}

export async function getEquipmentCollection(): Promise<Collection<EquipmentDocument>> {
  const db = await getMongoDb();
  return db.collection<EquipmentDocument>(COLLECTION_NAMES.equipment);
}

export async function getInspectionsCollection(): Promise<Collection<InspectionDocument>> {
  const db = await getMongoDb();
  return db.collection<InspectionDocument>(COLLECTION_NAMES.inspections);
}

export async function getFindingsCollection(): Promise<Collection<FindingDocument>> {
  const db = await getMongoDb();
  return db.collection<FindingDocument>(COLLECTION_NAMES.findings);
}

export async function getEvidenceMetadataCollection(): Promise<Collection<EvidenceMetadataDocument>> {
  const db = await getMongoDb();
  return db.collection<EvidenceMetadataDocument>(COLLECTION_NAMES.evidenceMetadata);
}

export async function getAuditEventsCollection(): Promise<Collection<AuditEventDocument>> {
  const db = await getMongoDb();
  return db.collection<AuditEventDocument>(COLLECTION_NAMES.auditEvents);
}
