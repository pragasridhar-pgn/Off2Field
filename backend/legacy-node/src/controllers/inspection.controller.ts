import type { Request, Response, NextFunction } from "express";
import {
  listInspections,
  getInspectionById,
  upsertInspection,
  deleteInspectionById,
  backupInspectionsBatch,
  validateInspectionReadings,
  listFindings,
  upsertFinding,
} from "../services/inspection/inspection.service.js";
import { recordAuditEvent } from "../services/audit.service.js";

export async function listInspectionsHandler(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const all = await listInspections();
    res.json({ total: all.length, data: all });
  } catch (err) {
    next(err);
  }
}

export async function getInspectionHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const record = await getInspectionById(req.params.id);
    if (!record) {
      res.status(404).json({ error: "INSPECTION_NOT_FOUND", message: `Inspection '${req.params.id}' not found.` });
      return;
    }
    res.json({ data: record });
  } catch (err) {
    next(err);
  }
}

export async function createInspectionHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const saved = await upsertInspection(req.body);
    await recordAuditEvent({
      action: "INSPECTION_CREATED",
      user: saved.officerId || "Officer",
      inspectionId: saved.id,
      details: `Created inspection ${saved.id} (${saved.machine || "asset"}).`,
    });
    res.status(201).json({ success: true, data: saved });
  } catch (err) {
    next(err);
  }
}

export async function updateInspectionHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const saved = await upsertInspection({ ...req.body, id: req.params.id });
    res.json({ success: true, data: saved });
  } catch (err) {
    next(err);
  }
}

export async function deleteInspectionHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const deleted = await deleteInspectionById(req.params.id);
    if (!deleted) {
      res.status(404).json({ error: "INSPECTION_NOT_FOUND", message: `Inspection '${req.params.id}' not found.` });
      return;
    }
    res.json({ success: true, id: req.params.id });
  } catch (err) {
    next(err);
  }
}

export async function backupInspectionsHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { inspections, officerId, deviceId } = req.body;
    if (!Array.isArray(inspections)) {
      res.status(400).json({
        error: "INVALID_PAYLOAD",
        message: "Expected 'inspections' array in request body.",
      });
      return;
    }
    const result = await backupInspectionsBatch(inspections, officerId, deviceId);
    await recordAuditEvent({
      action: "INSPECTION_BACKUP",
      user: officerId || "Officer",
      details: `Backed up ${result.backedUpCount} inspection records from device ${deviceId || "Handheld"}.`,
    });
    res.json({ success: true, ...result });
  } catch (err) {
    next(err);
  }
}

export function validateInspectionHandler(req: Request, res: Response): void {
  const { assetCode, readings } = req.body;
  if (!assetCode || !readings) {
    res.status(400).json({
      error: "INVALID_PAYLOAD",
      message: "Missing 'assetCode' or 'readings' in request.",
    });
    return;
  }
  const result = validateInspectionReadings(assetCode, readings);
  if (!result) {
    res.status(404).json({ error: "ASSET_NOT_FOUND" });
    return;
  }
  res.json(result);
}

export async function listFindingsHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await listFindings(req.params.id);
    res.json({ total: data.length, data });
  } catch (err) {
    next(err);
  }
}

export async function createFindingHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const finding = await upsertFinding({ ...req.body, inspectionId: req.params.id });
    res.status(201).json({ success: true, data: finding });
  } catch (err) {
    next(err);
  }
}
