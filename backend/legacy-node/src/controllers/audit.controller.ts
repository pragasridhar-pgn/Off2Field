import type { Request, Response, NextFunction } from "express";
import { getAuditEvents, recordAuditEvent } from "../services/audit.service.js";

export async function listAuditLogsHandler(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    res.json(await getAuditEvents(50));
  } catch (err) {
    next(err);
  }
}

export async function createAuditLogHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { action, user, assetId, inspectionId, details, isOffline } = req.body;
    if (!action || !user) {
      res.status(400).json({ error: "MISSING_ACTION_OR_USER" });
      return;
    }
    const entry = await recordAuditEvent({
      action,
      user,
      assetId,
      inspectionId,
      details,
      isOffline,
      ip: req.ip,
    });
    res.json({ success: true, logId: entry.id });
  } catch (err) {
    next(err);
  }
}
