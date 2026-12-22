import type { Request, Response } from "express";
import { APP_CONFIG } from "../config/appConfig.js";
import { getMongoStatus, pingMongoDB } from "../database/mongodb.js";
import {
  SEED_EQUIPMENT_ASSETS,
  GOVERNMENT_FACILITIES,
  EQUIPMENT_INSPECTION_TEMPLATES,
} from "../../../../shared/constants/equipmentCatalog.js";
import { getBackedUpInspectionsCount } from "../services/inspection/inspection.service.js";
import { getStoredEvidenceCount } from "../services/gridfs/gridfs.service.js";
import { getAuditLogCount } from "../services/audit.service.js";

export function getHealth(_req: Request, res: Response): void {
  const mongoStatus = getMongoStatus();
  const mongoServiceState = mongoStatus.connected
    ? "connected"
    : mongoStatus.configured
      ? "configured"
      : "not_configured";

  res.json({
    status: "ok",
    application: APP_CONFIG.applicationLabel,
    version: APP_CONFIG.version,
    uptimeSeconds: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || "development",
    services: {
      apiServer: "healthy",
      syncGateway: "healthy",
      equipmentCatalog: "loaded",
      auditLogger: "active",
      mongodb: mongoServiceState,
    },
    stats: {
      equipmentAssetsCount: SEED_EQUIPMENT_ASSETS.length,
      facilitiesCount: GOVERNMENT_FACILITIES.length,
      templatesCount: EQUIPMENT_INSPECTION_TEMPLATES.length,
      backedUpInspectionsCount: getBackedUpInspectionsCount(),
      evidenceRecordsCount: getStoredEvidenceCount(),
      auditLogsCount: getAuditLogCount(),
      mongodbConfigured: mongoStatus.configured ? 1 : 0,
    },
    mongodb: {
      configured: mongoStatus.configured,
      connected: mongoStatus.connected,
      dbName: mongoStatus.dbName,
      bucketName: mongoStatus.bucketName,
    },
  });
}

export async function getMongoStatusHandler(_req: Request, res: Response): Promise<void> {
  const status = getMongoStatus();
  if (!status.configured) {
    res.status(503).json({ ok: false, ...status });
    return;
  }

  const ping = await pingMongoDB();
  res.status(ping.ok ? 200 : 503).json({
    ...status,
    ...ping,
    connected: ping.connected,
  });
}

export function getSystemConfig(_req: Request, res: Response): void {
  res.json({
    appName: APP_CONFIG.appName,
    appTitle: APP_CONFIG.appTitle,
    version: APP_CONFIG.version,
    countryCode: APP_CONFIG.countryCode,
    supportedRegions: APP_CONFIG.supportedRegions,
    departments: APP_CONFIG.departments,
    features: APP_CONFIG.features,
  });
}
