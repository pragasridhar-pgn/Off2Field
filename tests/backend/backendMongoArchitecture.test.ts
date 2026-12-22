import { describe, it, expect, beforeEach, beforeAll, afterAll, vi } from "vitest";
import type { Server } from "node:http";

// In-memory mock MongoDB collections for testing Auth, RBAC, CRUD, and Conflict Resolution
const mockCollections = new Map<string, Map<string, Record<string, any>>>();

function getCol(name: string) {
  if (!mockCollections.has(name)) mockCollections.set(name, new Map());
  return mockCollections.get(name)!;
}

function matchesFilter(doc: Record<string, any>, filter: Record<string, any> = {}): boolean {
  for (const [k, v] of Object.entries(filter)) {
    if (k === "$or" && Array.isArray(v)) {
      if (!v.some(sub => matchesFilter(doc, sub))) return false;
      continue;
    }
    if (doc[k] !== v) return false;
  }
  return true;
}

vi.mock("mongodb", () => {
  class MockObjectId {
    val: string;
    constructor(hex?: string) {
      this.val = hex || "000000000000000000000001";
    }
    toString() {
      return this.val;
    }
    static isValid(id: string) {
      return typeof id === "string" && /^[0-9a-fA-F]{24}$/.test(id);
    }
  }
  class MockGridFSBucket {
    constructor(_db: any, _opts?: any) {}
    find() {
      const c = { sort() { return c; }, limit() { return c; }, async toArray() { return []; } };
      return c;
    }
  }
  class MockMongoClient {
    async connect() { return this; }
    async close() {}
    db() {
      return {
        async command() { return { ok: 1 }; },
        collection(name: string) {
          return {
            async createIndex() { return "idx"; },
            async countDocuments(filter: any = {}) {
              return Array.from(getCol(name).values()).filter(d => matchesFilter(d, filter)).length;
            },
            async insertOne(doc: Record<string, any>) {
              const key = doc.uid || doc.id || String(getCol(name).size + 1);
              getCol(name).set(key, { ...doc });
              return { insertedId: key };
            },
            async findOne(filter: Record<string, any>) {
              for (const d of getCol(name).values()) {
                if (matchesFilter(d, filter)) return { ...d };
              }
              return null;
            },
            async updateOne(filter: Record<string, any>, update: any, opts?: any) {
              const col = getCol(name);
              for (const [k, d] of col.entries()) {
                if (matchesFilter(d, filter)) {
                  const next = { ...d, ...(update.$set || {}) };
                  col.set(k, next);
                  return { matchedCount: 1, modifiedCount: 1 };
                }
              }
              if (opts?.upsert && update.$set) {
                const key = update.$set.uid || update.$set.id || filter.id || String(col.size + 1);
                col.set(key, { ...update.$set });
                return { matchedCount: 0, upsertedCount: 1 };
              }
              return { matchedCount: 0, modifiedCount: 0 };
            },
            async findOneAndUpdate(filter: Record<string, any>, update: any) {
              const col = getCol(name);
              for (const [k, d] of col.entries()) {
                if (matchesFilter(d, filter)) {
                  const next = { ...d, ...(update.$set || {}) };
                  col.set(k, next);
                  return { ...next };
                }
              }
              return null;
            },
            async deleteOne(filter: Record<string, any>) {
              const col = getCol(name);
              for (const [k, d] of col.entries()) {
                if (matchesFilter(d, filter)) {
                  col.delete(k);
                  return { deletedCount: 1 };
                }
              }
              return { deletedCount: 0 };
            },
            find(filter: Record<string, any> = {}) {
              let rows = Array.from(getCol(name).values()).filter(d => matchesFilter(d, filter));
              const cursor = {
                sort() { return cursor; },
                limit(n: number) { rows = rows.slice(0, n); return cursor; },
                async toArray() { return rows.map(r => ({ ...r })); },
              };
              return cursor;
            },
          };
        },
      };
    }
  }
  return { MongoClient: MockMongoClient, GridFSBucket: MockGridFSBucket, ObjectId: MockObjectId };
});

import { hashPassword, verifyPassword, signHmacToken, verifyHmacToken } from "../../backend/legacy-node/src/utils/crypto";
import { resolveConflict } from "../../backend/legacy-node/src/services/sync/conflict.service";
import { closeMongoDB } from "../../backend/legacy-node/src/database/mongodb";
import { createExpressApp } from "../../backend/legacy-node/src/app";

describe("OFF2FIELD Backend MongoDB Architecture (Auth, RBAC, CRUD, Sync)", () => {
  const originalUri = process.env.MONGODB_URI;
  const originalSecret = process.env.JWT_SECRET;
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    process.env.MONGODB_URI = "mongodb+srv://test:test@cluster0.mock.mongodb.net/OFF2FIELD";
    process.env.JWT_SECRET = "test-secret-key-for-unit-tests-only-12345";
    const app = createExpressApp();
    await new Promise<void>(resolve => {
      server = app.listen(0, () => {
        const addr = server.address();
        if (addr && typeof addr === "object") baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    await closeMongoDB();
    if (server) await new Promise<void>(resolve => server.close(() => resolve()));
    if (originalUri === undefined) delete process.env.MONGODB_URI;
    else process.env.MONGODB_URI = originalUri;
    if (originalSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalSecret;
  });

  beforeEach(async () => {
    mockCollections.clear();
    await closeMongoDB();
  });

  it("hashes passwords with unique per-user random salt and verifies in constant time", () => {
    const h1 = hashPassword("SecretPass#123");
    const h2 = hashPassword("SecretPass#123");
    expect(h1).not.toBe(h2);
    expect(h1.startsWith("scrypt$")).toBe(true);
    expect(verifyPassword("SecretPass#123", h1)).toBe(true);
    expect(verifyPassword("WrongPass", h1)).toBe(false);
  });

  it("signs, verifies, and rejects tampered or expired HMAC tokens", () => {
    const secret = "unit-test-hmac-secret-0123456789";
    const now = Math.floor(Date.now() / 1000);
    const token = signHmacToken({ sub: "usr_1", role: "Admin", exp: now + 60 }, secret);
    expect(verifyHmacToken(token, secret)?.exp).toBe(now + 60);
    expect(verifyHmacToken(token + "tamper", secret)).toBeNull();
    const expired = signHmacToken({ sub: "usr_1", exp: now - 10 }, secret);
    expect(verifyHmacToken(expired, secret)).toBeNull();
  });

  it("resolves offline vs cloud conflicts under LAST_WRITE_WINS, LOCAL_WINS, and CLOUD_WINS", () => {
    const local = { id: "INS-1", notes: "local edit", updatedAt: "2026-12-22T12:00:00.000Z" };
    const cloud = { id: "INS-1", notes: "cloud edit", updatedAt: "2026-12-22T10:00:00.000Z" };

    expect(resolveConflict(local, cloud, "LAST_WRITE_WINS").winner).toBe("LOCAL");
    expect(resolveConflict(cloud, local, "LAST_WRITE_WINS").winner).toBe("CLOUD");
    expect(resolveConflict(cloud, local, "LOCAL_WINS").winner).toBe("LOCAL");
    expect(resolveConflict(local, cloud, "CLOUD_WINS").winner).toBe("CLOUD");
  });

  it("registers users, enforces login & RBAC, and supports inspection/findings CRUD + sync conflict handling", async () => {
    // 1. Register an Admin and an Inspector
    const adminReg = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        phone: "9123456780",
        password: "AdminPassword123",
        name: "Dr. Admin",
        role: "Admin",
      }),
    });
    expect(adminReg.status).toBe(201);
    const adminData = await adminReg.json();
    expect(adminData.token).toBeDefined();
    expect(adminData.user.passwordHash).toBeUndefined();

    const inspReg = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        phone: "9842635574",
        password: "InspectorPassword123",
        name: "Mohammed Sameer",
        role: "Field Inspector",
      }),
    });
    expect(inspReg.status).toBe(201);
    const inspData = await inspReg.json();

    // 2. Login fails on wrong password, succeeds on right password
    const badLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: "9842635574", password: "wrong" }),
    });
    expect(badLogin.status).toBe(401);

    const okLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: "9842635574", password: "InspectorPassword123" }),
    });
    expect(okLogin.status).toBe(200);

    // 3. RBAC: Inspector forbidden from /api/auth/users; Admin allowed
    const inspUsers = await fetch(`${baseUrl}/api/auth/users`, {
      headers: { Authorization: `Bearer ${inspData.token}` },
    });
    expect(inspUsers.status).toBe(403);

    const adminUsers = await fetch(`${baseUrl}/api/auth/users`, {
      headers: { Authorization: `Bearer ${adminData.token}` },
    });
    expect(adminUsers.status).toBe(200);
    expect((await adminUsers.json()).total).toBe(2);

    // 4. Unauthenticated request blocked on protected routes
    const noAuth = await fetch(`${baseUrl}/api/auth/me`);
    expect(noAuth.status).toBe(401);

    // 5. Inspection + Finding CRUD
    const createInsp = await fetch(`${baseUrl}/api/inspections`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: "INS-MONGO-CRUD-01",
        machine: "TRF-102",
        site: "Substation A",
        status: "DRAFT",
        notes: "Initial offline draft",
        updatedAt: "2026-12-22T10:00:00.000Z",
      }),
    });
    expect(createInsp.status).toBe(201);

    const addFinding = await fetch(`${baseUrl}/api/inspections/INS-MONGO-CRUD-01/findings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        inspectionId: "INS-MONGO-CRUD-01",
        assetId: "TRF-102",
        title: "Minor gasket seepage",
        severity: "HIGH",
        remark: "Monitor next cycle",
      }),
    });
    expect(addFinding.status).toBe(201);

    const findings = await fetch(`${baseUrl}/api/inspections/INS-MONGO-CRUD-01/findings`);
    expect((await findings.json()).total).toBe(1);

    // 6. Sync push with newer offline edit wins conflict resolution
    const syncPush = await fetch(`${baseUrl}/api/sync/push`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userId: inspData.user.uid,
        deviceId: "DEV-0001",
        strategy: "LAST_WRITE_WINS",
        items: [
          {
            id: "Q-SYNC-01",
            entityType: "INSPECTION",
            operationType: "UPDATE_INSPECTION",
            payload: {
              id: "INS-MONGO-CRUD-01",
              machine: "TRF-102",
              status: "SUBMITTED",
              notes: "Updated offline reading",
              updatedAt: "2026-12-22T12:00:00.000Z",
            },
          },
        ],
      }),
    });
    expect(syncPush.status).toBe(200);
    const syncRes = await syncPush.json();
    expect(syncRes.results[0].conflictResolved).toBe("LOCAL");

    const fetched = await fetch(`${baseUrl}/api/inspections/INS-MONGO-CRUD-01`);
    const fetchedJson = await fetched.json();
    expect(fetchedJson.data.status).toBe("SUBMITTED");
    expect(fetchedJson.data.notes).toBe("Updated offline reading");

    // 7. Only Admin/Supervisor can delete inspections
    const inspDel = await fetch(`${baseUrl}/api/inspections/INS-MONGO-CRUD-01`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${inspData.token}` },
    });
    expect(inspDel.status).toBe(403);

    const adminDel = await fetch(`${baseUrl}/api/inspections/INS-MONGO-CRUD-01`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${adminData.token}` },
    });
    expect(adminDel.status).toBe(200);
  });
});
