import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createExpressApp } from "../../backend/legacy-node/src/app";
import type { Server } from "http";

describe("OFF2FIELD Express API Backend Suite", () => {
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    const app = createExpressApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        const addr = server.address();
        if (addr && typeof addr === "object") {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  afterAll(async () => {
    if (server) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it("GET /api/health returns operational status and system stats", async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.status).toBe("ok");
    expect(data.application).toContain("OFF2FIELD");
    expect(data.version).toBe("2.0.0");
    expect(data.stats.equipmentAssetsCount).toBeGreaterThan(0);
    expect(data.stats.facilitiesCount).toBeGreaterThan(0);
  });

  it("GET /api/config returns platform features and departments", async () => {
    const res = await fetch(`${baseUrl}/api/config`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.appName).toBe("OFF2FIELD");
    expect(data.countryCode).toBe("+91");
    expect(data.features.offlineFirstDexie).toBe(true);
    expect(data.features.qrCodeAssetScanner).toBe(true);
  });

  it("GET /api/equipment returns full equipment catalog with filtering", async () => {
    const res = await fetch(`${baseUrl}/api/equipment`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.total).toBeGreaterThan(0);
    expect(Array.isArray(data.data)).toBe(true);

    // Filter by category
    const catRes = await fetch(`${baseUrl}/api/equipment?category=Transformers`);
    const catData = await catRes.json();
    expect(catData.data.every((a: any) => a.category === "Transformers")).toBe(true);
  });

  it("GET /api/equipment/:code returns single asset specification", async () => {
    const res = await fetch(`${baseUrl}/api/equipment/TRF-102`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.data.assetCode).toBe("TRF-102");
    expect(data.data.facility).toBeDefined();
    expect(data.data.template).toBeDefined();
  });

  it("GET /api/facilities returns government facilities", async () => {
    const res = await fetch(`${baseUrl}/api/facilities`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.total).toBeGreaterThan(0);
    expect(data.data[0].id).toBeDefined();
  });

  it("POST /api/inspections/backup accepts batch of offline inspections", async () => {
    const payload = {
      officerId: "OF-TEST-99",
      deviceId: "DEV-TEST-01",
      inspections: [
        {
          id: "INS-TEST-BACKUP-01",
          machine: "TRF-102",
          status: "SUBMITTED",
          resolved: true,
          checklist: [],
        },
      ],
    };

    const res = await fetch(`${baseUrl}/api/inspections/backup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.backedUpCount).toBe(1);
  });

  it("POST /api/sync/push processes and acknowledges queue batch", async () => {
    const payload = {
      userId: "OF-TEST-99",
      deviceId: "DEV-TEST-01",
      items: [
        {
          id: "QUEUE-TEST-01",
          entityType: "INSPECTION",
          operationType: "CREATE_INSPECTION",
          payload: { id: "INS-QUEUE-01", machine: "PMP-301" },
        },
      ],
    };

    const res = await fetch(`${baseUrl}/api/sync/push`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.processed).toBe(1);
  });

  it("GET /api/reports/summary returns analytics", async () => {
    const res = await fetch(`${baseUrl}/api/reports/summary`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.overview.passRatePercentage).toBeGreaterThan(0);
    expect(Array.isArray(data.categoryHealthBreakdown)).toBe(true);
  });

  it("POST /api/audit/log records audit trail event", async () => {
    const res = await fetch(`${baseUrl}/api/audit/log`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "TEST_EVENT",
        user: "Tester",
        details: "Automated verification test run",
      }),
    });

    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.success).toBe(true);
    expect(data.logId).toBeDefined();
  });
});
