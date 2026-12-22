import type { Request, Response, NextFunction } from "express";
import {
  listEquipment,
  getEquipmentByCodeOrId,
  upsertEquipment,
  deleteEquipmentById,
  listFacilities,
  listTemplates,
  getTemplateByEquipmentType,
} from "../services/equipment/equipment.service.js";

export async function listEquipmentHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { category, facilityId, search } = req.query;
    const results = await listEquipment({
      category: typeof category === "string" ? category : undefined,
      facilityId: typeof facilityId === "string" ? facilityId : undefined,
      search: typeof search === "string" ? search : undefined,
    });
    res.json({ total: results.length, data: results });
  } catch (err) {
    next(err);
  }
}

export async function getEquipmentHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const asset = await getEquipmentByCodeOrId(req.params.code);
    if (!asset) {
      res.status(404).json({
        error: "NOT_FOUND",
        message: `Equipment asset with code or ID '${req.params.code}' not found.`,
      });
      return;
    }
    res.json({ data: asset });
  } catch (err) {
    next(err);
  }
}

export async function createOrUpdateEquipmentHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const saved = await upsertEquipment(req.body);
    res.status(201).json({ success: true, data: saved });
  } catch (err) {
    next(err);
  }
}

export async function deleteEquipmentHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const deleted = await deleteEquipmentById(req.params.code);
    if (!deleted) {
      res.status(404).json({ error: "NOT_FOUND", message: "Equipment asset not found." });
      return;
    }
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

export function listFacilitiesHandler(_req: Request, res: Response): void {
  const data = listFacilities();
  res.json({ total: data.length, data });
}

export function listTemplatesHandler(_req: Request, res: Response): void {
  const data = listTemplates();
  res.json({ total: data.length, data });
}

export function getTemplateHandler(req: Request, res: Response): void {
  res.json({ data: getTemplateByEquipmentType(req.params.equipmentTypeId) });
}
