import type { Request, Response, NextFunction } from "express";
import { getSyncStatusSummary, processSyncPushBatch } from "../services/sync/sync.service.js";

export async function getSyncStatusHandler(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    res.json(await getSyncStatusSummary());
  } catch (err) {
    next(err);
  }
}

export async function syncPushHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { items, userId, deviceId, strategy } = req.body;
    if (!Array.isArray(items)) {
      res.status(400).json({
        error: "INVALID_ITEMS",
        message: "Expected 'items' array in sync push.",
      });
      return;
    }
    const result = await processSyncPushBatch({ items, userId, deviceId, strategy });
    res.json(result);
  } catch (err) {
    next(err);
  }
}
