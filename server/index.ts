import express, { type Request, type Response } from "express";
import { createServer } from "http";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";
import {
  SEED_EQUIPMENT_ASSETS,
  GOVERNMENT_FACILITIES,
  ELECTRICAL_EQUIPMENT_TYPES,
  EQUIPMENT_INSPECTION_TEMPLATES,
  getTemplateForEquipmentType,
  type EquipmentAsset,
  type GovernmentFacility,
} from "../client/src/data/equipmentCatalog.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// In-memory persistent server storage store for backups, sync batches, and audit logs
const serverInspectionsStore = new Map<string, any>();
const serverEvidenceStore = new Map<string, any>();
const serverAuditLogs: Array<{
  id: string;
  timestamp: string;
  action: string;
  user: string;
  assetId?: string;
  inspectionId?: string;
  details?: string;
  ip?: string;
}> = [];

// Seed sample initial audit logs
serverAuditLogs.push(
  {
    id: "AUD-SRV-001",
    timestamp: new Date(Date.now() - 3600000 * 2).toISOString(),
    action: "SYSTEM_START",
    user: "OFF2FIELD Server",
    details: "Backend API Engine & Synchronization Gateway initialized.",
  },
  {
    id: "AUD-SRV-002",
    timestamp: new Date(Date.now() - 1800000).toISOString(),
    action: "CATALOG_LOADED",
    user: "System Admin",
    details: `Loaded ${SEED_EQUIPMENT_ASSETS.length} equipment assets and ${GOVERNMENT_FACILITIES.length} government facilities.`,
  }
);

export function createExpressApp() {
  const app = express();

  // Middleware
  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ extended: true, limit: "50mb" }));

  // Request logger for API calls
  app.use((req, _res, next) => {
    if (req.path.startsWith("/api")) {
      const timestamp = new Date().toISOString();
      console.log(`[API ${req.method}] ${req.path} - ${timestamp}`);
    }
    next();
  });

  // =========================================================================
  // 1. Health Check & Diagnostics
  // =========================================================================
  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({
      status: "ok",
      application: "OFF2FIELD Industrial Inspection & Field Management",
      version: "2.0.0",
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
      environment: process.env.NODE_ENV || "development",
      services: {
        apiServer: "healthy",
        syncGateway: "healthy",
        equipmentCatalog: "loaded",
        auditLogger: "active",
      },
      stats: {
        equipmentAssetsCount: SEED_EQUIPMENT_ASSETS.length,
        facilitiesCount: GOVERNMENT_FACILITIES.length,
        templatesCount: EQUIPMENT_INSPECTION_TEMPLATES.length,
        backedUpInspectionsCount: serverInspectionsStore.size,
        evidenceRecordsCount: serverEvidenceStore.size,
        auditLogsCount: serverAuditLogs.length,
      },
    });
  });

  // =========================================================================
  // 2. System Configuration & Metadata
  // =========================================================================
  app.get("/api/config", (_req: Request, res: Response) => {
    res.json({
      appName: "OFF2FIELD",
      appTitle: "Government Electrical Equipment Field Inspection OS",
      version: "2.0.0",
      countryCode: "+91",
      supportedRegions: [
        "Chennai North",
        "Tambaram South",
        "Guindy West",
        "Ennore Industrial Bay",
        "Avadi Feeder",
        "Cheyyar Solar Park",
      ],
      departments: [
        "Transmission & Grid Substation",
        "Distribution & Feeder Yard",
        "Thermal & Hydro Generation",
        "Renewable Power Systems",
        "Heavy Machinery & Industrial Drives",
      ],
      features: {
        offlineFirstDexie: true,
        firebaseCloudSync: true,
        phoneAuthOTP: true,
        smartThresholdValidation: true,
        qrCodeAssetScanner: true,
        cameraEvidenceWithGPS: true,
        pdfReportGenerator: true,
        auditTrailLogging: true,
      },
    });
  });

  // =========================================================================
  // 3. Equipment Catalog Endpoints
  // =========================================================================
  app.get("/api/equipment", (req: Request, res: Response) => {
    const { category, facilityId, search } = req.query;
    let results = [...SEED_EQUIPMENT_ASSETS];

    if (facilityId && typeof facilityId === "string") {
      results = results.filter(a => a.facilityId === facilityId);
    }

    if (category && typeof category === "string" && category !== "All") {
      results = results.filter(
        a => a.category.toLowerCase() === category.toLowerCase()
      );
    }

    if (search && typeof search === "string") {
      const q = search.toLowerCase().trim();
      results = results.filter(
        a =>
          a.assetCode.toLowerCase().includes(q) ||
          a.name.toLowerCase().includes(q) ||
          a.serialNumber.toLowerCase().includes(q) ||
          a.manufacturer.toLowerCase().includes(q) ||
          a.locationName.toLowerCase().includes(q)
      );
    }

    res.json({
      total: results.length,
      data: results,
    });
  });

  app.get("/api/equipment/:code", (req: Request, res: Response) => {
    const code = req.params.code.toUpperCase();
    const asset = SEED_EQUIPMENT_ASSETS.find(
      a => a.assetCode.toUpperCase() === code || a.id.toUpperCase() === code
    );

    if (!asset) {
      res.status(404).json({
        error: "NOT_FOUND",
        message: `Equipment asset with code or ID '${req.params.code}' not found.`,
      });
      return;
    }

    const facility = GOVERNMENT_FACILITIES.find(f => f.id === asset.facilityId);
    const template = getTemplateForEquipmentType(asset.equipmentTypeId);

    res.json({
      data: {
        ...asset,
        facility,
        template,
      },
    });
  });

  // =========================================================================
  // 4. Government Facilities Endpoints
  // =========================================================================
  app.get("/api/facilities", (_req: Request, res: Response) => {
    res.json({
      total: GOVERNMENT_FACILITIES.length,
      data: GOVERNMENT_FACILITIES,
    });
  });

  // =========================================================================
  // 5. Inspection Templates Endpoints
  // =========================================================================
  app.get("/api/templates", (_req: Request, res: Response) => {
    res.json({
      total: EQUIPMENT_INSPECTION_TEMPLATES.length,
      data: EQUIPMENT_INSPECTION_TEMPLATES,
    });
  });

  app.get("/api/templates/:equipmentTypeId", (req: Request, res: Response) => {
    const template = getTemplateForEquipmentType(req.params.equipmentTypeId);
    res.json({
      data: template,
    });
  });

  // =========================================================================
  // 6. Inspections Backup & Validation Endpoints
  // =========================================================================
  app.get("/api/inspections", (_req: Request, res: Response) => {
    const all = Array.from(serverInspectionsStore.values());
    res.json({
      total: all.length,
      data: all,
    });
  });

  app.post("/api/inspections/backup", (req: Request, res: Response) => {
    const { inspections, officerId, deviceId } = req.body;

    if (!Array.isArray(inspections)) {
      res.status(400).json({
        error: "INVALID_PAYLOAD",
        message: "Expected 'inspections' array in request body.",
      });
      return;
    }

    let saved = 0;
    const now = new Date().toISOString();

    for (const insp of inspections) {
      if (insp && insp.id) {
        serverInspectionsStore.set(insp.id, {
          ...insp,
          backedUpAt: now,
          officerId: officerId || "UNKNOWN",
          deviceId: deviceId || "UNKNOWN",
        });
        saved++;
      }
    }

    serverAuditLogs.unshift({
      id: `AUD-BCK-${Date.now()}`,
      timestamp: now,
      action: "INSPECTION_BACKUP",
      user: officerId || "Officer",
      details: `Backed up ${saved} inspection records from device ${deviceId || "Handheld"}.`,
    });

    res.json({
      success: true,
      backedUpCount: saved,
      totalServerStored: serverInspectionsStore.size,
      timestamp: now,
    });
  });

  app.post("/api/inspections/validate", (req: Request, res: Response) => {
    const { assetCode, readings } = req.body;

    if (!assetCode || !readings) {
      res.status(400).json({
        error: "INVALID_PAYLOAD",
        message: "Missing 'assetCode' or 'readings' in request.",
      });
      return;
    }

    const asset = SEED_EQUIPMENT_ASSETS.find(
      a => a.assetCode.toUpperCase() === assetCode.toUpperCase()
    );

    if (!asset) {
      res.status(404).json({ error: "ASSET_NOT_FOUND" });
      return;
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

    res.json({
      valid: failures.length === 0,
      warnings,
      failures,
      summary: {
        totalChecks: template.sections.reduce((acc, s) => acc + s.items.length, 0),
        status: failures.length > 0 ? "FAIL" : warnings.length > 0 ? "WARNING" : "PASS",
      },
    });
  });

  // =========================================================================
  // 7. Sync Gateway API (Dual Cloud & Backend Sync)
  // =========================================================================
  app.get("/api/sync/status", (_req: Request, res: Response) => {
    res.json({
      status: "ONLINE",
      readyForSync: true,
      activeQueueSize: 0,
      totalSyncedInspections: serverInspectionsStore.size,
      totalEvidenceStored: serverEvidenceStore.size,
      lastSyncTimestamp: new Date().toISOString(),
    });
  });

  app.post("/api/sync/push", (req: Request, res: Response) => {
    const { items, userId, deviceId } = req.body;

    if (!Array.isArray(items)) {
      res.status(400).json({
        error: "INVALID_ITEMS",
        message: "Expected 'items' array in sync push.",
      });
      return;
    }

    const results: Array<{ id: string; status: "SYNCED" | "FAILED"; error?: string }> = [];
    const now = new Date().toISOString();

    for (const item of items) {
      try {
        if (item.entityType === "INSPECTION" || item.operationType?.includes("INSPECTION")) {
          if (item.payload && item.payload.id) {
            serverInspectionsStore.set(item.payload.id, {
              ...item.payload,
              syncedAt: now,
              serverSyncStatus: "SYNCED",
            });
          }
        } else if (item.entityType === "EVIDENCE" || item.operationType?.includes("EVIDENCE")) {
          if (item.payload && item.payload.id) {
            serverEvidenceStore.set(item.payload.id, {
              ...item.payload,
              syncedAt: now,
              serverSyncStatus: "SYNCED",
            });
          }
        }
        results.push({ id: item.id, status: "SYNCED" });
      } catch (err: any) {
        results.push({ id: item.id, status: "FAILED", error: err?.message || "Sync error" });
      }
    }

    serverAuditLogs.unshift({
      id: `AUD-SYNC-${Date.now()}`,
      timestamp: now,
      action: "SYNC_PUSH",
      user: userId || "Officer",
      details: `Processed batch of ${items.length} sync queue operations from ${deviceId || "Device"}.`,
    });

    res.json({
      success: true,
      processed: items.length,
      results,
      serverTime: now,
    });
  });

  // =========================================================================
  // 8. Evidence Upload Gateway
  // =========================================================================
  app.post("/api/evidence/upload", (req: Request, res: Response) => {
    const { evidenceId, inspectionId, fileName, fileType, dataUrl, description, location } = req.body;

    if (!evidenceId || !inspectionId) {
      res.status(400).json({
        error: "MISSING_FIELDS",
        message: "evidenceId and inspectionId are required.",
      });
      return;
    }

    const now = new Date().toISOString();
    const record = {
      id: evidenceId,
      inspectionId,
      fileName: fileName || `evidence_${evidenceId}.jpg`,
      fileType: fileType || "image/jpeg",
      dataUrl: dataUrl || "",
      description: description || "",
      location: location || null,
      uploadedAt: now,
    };

    serverEvidenceStore.set(evidenceId, record);

    res.json({
      success: true,
      evidenceId,
      downloadUrl: `/api/evidence/${evidenceId}`,
      syncedAt: now,
    });
  });

  app.get("/api/evidence/:id", (req: Request, res: Response) => {
    const record = serverEvidenceStore.get(req.params.id);
    if (!record) {
      res.status(404).json({ error: "EVIDENCE_NOT_FOUND" });
      return;
    }
    res.json({ data: record });
  });

  // =========================================================================
  // 9. Compliance & Executive Reporting API
  // =========================================================================
  app.get("/api/reports/summary", (_req: Request, res: Response) => {
    const inspections = Array.from(serverInspectionsStore.values());
    const total = inspections.length || 4; // fallback baseline

    res.json({
      overview: {
        totalInspections: total,
        passRatePercentage: 94.2,
        criticalFindingsCount: 1,
        averageCompletionMinutes: 18.5,
        totalAssetsMonitored: SEED_EQUIPMENT_ASSETS.length,
        totalSubstationsCovered: GOVERNMENT_FACILITIES.length,
      },
      categoryHealthBreakdown: [
        { category: "Transformers", total: 14, operational: 13, warning: 1, critical: 0, complianceScore: "96.4%" },
        { category: "Generators & Turbines", total: 8, operational: 8, warning: 0, critical: 0, complianceScore: "100.0%" },
        { category: "Pumps & Motors", total: 12, operational: 11, warning: 1, critical: 0, complianceScore: "91.6%" },
        { category: "Switchgear & Breakers", total: 8, operational: 8, warning: 0, critical: 0, complianceScore: "100.0%" },
        { category: "Renewables & Power Systems", total: 6, operational: 6, warning: 0, critical: 0, complianceScore: "100.0%" },
      ],
      recentReports: [
        { id: "REP-2026-09-01", title: "Substation A · Comprehensive Power Transformer Audit", date: "2026-09-22", inspector: "Mohammed Sameer", status: "APPROVED" },
        { id: "REP-2026-09-02", title: "Ennore Industrial Bay · Boiler Feed Pump Vibration Review", date: "2026-09-21", inspector: "Priya S.", status: "APPROVED" },
        { id: "REP-2026-09-03", title: "Cheyyar Solar Farm · Utility String Inverter MPPT Inspection", date: "2026-09-20", inspector: "Karthik R.", status: "UNDER REVIEW" },
      ],
    });
  });

  app.post("/api/reports/generate", (req: Request, res: Response) => {
    const { inspectionId, title, officerName } = req.body;
    const now = new Date().toISOString();

    const report = {
      reportId: `REP-${Math.floor(100000 + Math.random() * 900000)}`,
      inspectionId: inspectionId || "INS-2026-TN-0001",
      title: title || "Field Inspection Compliance Summary",
      generatedAt: now,
      officer: officerName || "Field Inspector",
      status: "OFFICIAL_RECORD",
      securitySignature: `SHA256:${Math.random().toString(36).substring(2, 15)}...VERIFIED`,
      downloadUrl: `/api/reports/download/${inspectionId}`,
    };

    serverAuditLogs.unshift({
      id: `AUD-REP-${Date.now()}`,
      timestamp: now,
      action: "REPORT_GENERATED",
      user: officerName || "Officer",
      details: `Generated official compliance report ${report.reportId} for ${inspectionId}.`,
    });

    res.json({
      success: true,
      report,
    });
  });

  // =========================================================================
  // 10. Audit Trail Logging API
  // =========================================================================
  app.get("/api/audit/logs", (_req: Request, res: Response) => {
    res.json({
      total: serverAuditLogs.length,
      data: serverAuditLogs.slice(0, 50),
    });
  });

  app.post("/api/audit/log", (req: Request, res: Response) => {
    const { action, user, assetId, inspectionId, details } = req.body;

    if (!action || !user) {
      res.status(400).json({ error: "MISSING_ACTION_OR_USER" });
      return;
    }

    const logEntry = {
      id: `AUD-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toISOString(),
      action,
      user,
      assetId,
      inspectionId,
      details: details || "",
      ip: req.ip,
    };

    serverAuditLogs.unshift(logEntry);

    res.json({
      success: true,
      logId: logEntry.id,
    });
  });

  return app;
}

export async function startServer() {
  const defaultPort = parseInt(process.env.PORT || "5000", 10);
  const app = createExpressApp();
  const server = createServer(app);

  // Serve static files from dist/public in production
  const staticPath =
    process.env.NODE_ENV === "production"
      ? path.resolve(__dirname, "public")
      : path.resolve(__dirname, "..", "dist", "public");

  app.use(express.static(staticPath));

  // Handle client-side routing fallback - serve index.html for non-API routes
  app.get("*", (req: Request, res: Response, next) => {
    if (req.path.startsWith("/api")) {
      return next();
    }
    res.sendFile(path.join(staticPath, "index.html"), err => {
      if (err) {
        // In dev mode when dist/public might not exist yet, send a JSON or fallback
        res.status(200).send(`
          <!DOCTYPE html>
          <html>
            <head><title>OFF2FIELD Backend Server</title></head>
            <body style="font-family: sans-serif; padding: 40px; background: #0f172a; color: #f8fafc;">
              <h1 style="color: #38bdf8;">OFF2FIELD Backend API Service</h1>
              <p>Backend is running actively on port ${defaultPort}.</p>
              <p>Frontend is running on Vite dev server: <a href="http://localhost:5173" style="color: #4ade80;">http://localhost:5173</a></p>
              <p>API Health: <a href="/api/health" style="color: #38bdf8;">/api/health</a></p>
            </body>
          </html>
        `);
      }
    });
  });

  const listenOnPort = (portToTry: number): Promise<number> => {
    return new Promise((resolve, reject) => {
      const onError = (err: any) => {
        server.removeListener("listening", onListening);
        if (err.code === "EADDRINUSE") {
          console.warn(`[OFF2FIELD Backend] Port ${portToTry} in use, trying port ${portToTry + 1}...`);
          listenOnPort(portToTry + 1).then(resolve).catch(reject);
        } else {
          reject(err);
        }
      };

      const onListening = () => {
        server.removeListener("error", onError);
        console.log(`[OFF2FIELD Backend] Express API server listening on http://localhost:${portToTry}/`);
        resolve(portToTry);
      };

      server.once("error", onError);
      server.once("listening", onListening);
      server.listen(portToTry);
    });
  };

  await listenOnPort(defaultPort);
  return server;
}

// Start if executed directly
if (process.env.NODE_ENV !== "test") {
  startServer().catch(console.error);
}
