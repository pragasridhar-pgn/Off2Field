import type { Db } from "mongodb";
import { sanitizeMongoError } from "../utils/sanitize.js";

/**
 * Ensures indexes exist across all canonical OFF2FIELD MongoDB collections and GridFS files.
 * Failures are non-fatal so read/write operations still proceed under restricted Atlas roles.
 */
export async function ensureAllIndexes(db: Db, bucketName: string): Promise<void> {
  try {
    await Promise.all([
      db.collection("users").createIndex({ uid: 1 }, { unique: true }),
      db.collection("users").createIndex({ phone: 1 }, { unique: true }),
      db.collection("users").createIndex({ email: 1 }, { sparse: true }),
      db.collection("equipment").createIndex({ id: 1 }, { unique: true }),
      db.collection("equipment").createIndex({ assetCode: 1 }, { unique: true }),
      db.collection("equipment").createIndex({ facilityId: 1, category: 1 }),
      db.collection("inspections").createIndex({ id: 1 }, { unique: true }),
      db.collection("inspections").createIndex({ userId: 1, updatedAt: -1 }),
      db.collection("inspections").createIndex({ machine: 1, status: 1 }),
      db.collection("findings").createIndex({ id: 1 }, { unique: true }),
      db.collection("findings").createIndex({ inspectionId: 1, severity: 1 }),
      db.collection("evidenceMetadata").createIndex({ id: 1 }, { unique: true }),
      db.collection("evidenceMetadata").createIndex({ inspectionId: 1, createdAt: -1 }),
      db.collection("auditEvents").createIndex({ id: 1 }, { unique: true }),
      db.collection("auditEvents").createIndex({ timestamp: -1 }),
      db.collection(`${bucketName}.files`).createIndex({ "metadata.evidenceId": 1 }),
      db.collection(`${bucketName}.files`).createIndex({ "metadata.inspectionId": 1 }),
      db.collection(`${bucketName}.files`).createIndex({ uploadDate: -1 }),
    ]);
  } catch (err) {
    console.warn("[MongoDB] Could not ensure all indexes:", sanitizeMongoError(err));
  }
}
