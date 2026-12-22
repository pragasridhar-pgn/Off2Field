import { describe, it, expect, beforeEach, beforeAll, afterAll, vi } from "vitest";
import { Readable, Writable } from "node:stream";
import type { Server } from "node:http";
import "fake-indexeddb/auto";

// In-memory mock GridFS storage for deterministic testing without live credentials
const mockGridFiles = new Map<
  string,
  {
    _id: { toString(): string; equals(other: any): boolean };
    filename: string;
    length: number;
    uploadDate: Date;
    metadata: Record<string, any>;
    data: Buffer;
  }
>();
let nextMockId = 1;

function makeMockObjectId(hex?: string) {
  const idStr = hex || String(nextMockId++).padStart(24, "0");
  return {
    toString: () => idStr,
    equals: (other: any) => Boolean(other && other.toString() === idStr),
  };
}

vi.mock("mongodb", () => {
  class MockObjectId {
    private val: string;
    constructor(hex?: string) {
      this.val = hex || String(nextMockId++).padStart(24, "0");
    }
    toString() {
      return this.val;
    }
    equals(other: any) {
      return Boolean(other && other.toString() === this.val);
    }
    static isValid(id: string) {
      return typeof id === "string" && /^[0-9a-fA-F]{24}$/.test(id);
    }
  }

  class MockGridFSBucket {
    bucketName: string;
    constructor(_db: any, opts?: { bucketName?: string }) {
      this.bucketName = opts?.bucketName || "fs";
    }
    openUploadStream(filename: string, opts?: { metadata?: Record<string, any> }) {
      const id = new MockObjectId();
      const chunks: Buffer[] = [];
      const stream = new Writable({
        write(chunk, _enc, cb) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
          cb();
        },
        final(cb) {
          const data = Buffer.concat(chunks);
          mockGridFiles.set(id.toString(), {
            _id: id,
            filename,
            length: data.length,
            uploadDate: new Date(),
            metadata: opts?.metadata || {},
            data,
          });
          cb();
        },
      }) as Writable & { id: MockObjectId };
      stream.id = id;
      return stream;
    }
    openDownloadStream(id: any) {
      const rec = mockGridFiles.get(id.toString());
      if (!rec) {
        const s = new Readable({
          read() {
            this.destroy(new Error(`File not found for id ${id.toString()}`));
          },
        });
        return s;
      }
      return Readable.from([rec.data]);
    }
    find(filter: Record<string, any> = {}) {
      let rows = Array.from(mockGridFiles.values()).filter(f => {
        if (filter._id && f._id.toString() !== filter._id.toString()) return false;
        if (filter["metadata.evidenceId"] && f.metadata?.evidenceId !== filter["metadata.evidenceId"]) {
          return false;
        }
        if (filter["metadata.inspectionId"] && f.metadata?.inspectionId !== filter["metadata.inspectionId"]) {
          return false;
        }
        return true;
      });
      const cursor = {
        sort(spec: Record<string, number>) {
          if (spec.uploadDate === -1) {
            rows = rows.sort((a, b) => b.uploadDate.getTime() - a.uploadDate.getTime());
          }
          return cursor;
        },
        limit(n: number) {
          rows = rows.slice(0, n);
          return cursor;
        },
        async toArray() {
          return rows;
        },
      };
      return cursor;
    }
    async delete(id: any) {
      const key = id.toString();
      if (!mockGridFiles.has(key)) {
        throw new Error(`File not found for id ${key}`);
      }
      mockGridFiles.delete(key);
    }
  }

  class MockMongoClient {
    uri: string;
    constructor(uri: string) {
      this.uri = uri;
    }
    async connect() {
      return this;
    }
    db(_name: string) {
      return {
        async command() {
          return { ok: 1 };
        },
        collection() {
          return {
            async createIndex() {
              return "idx";
            },
            async insertOne() {
              return { insertedId: "mock" };
            },
            async updateOne() {
              return { matchedCount: 1, modifiedCount: 1 };
            },
            async countDocuments() {
              return 0;
            },
            find() {
              const c = {
                sort() { return c; },
                limit() { return c; },
                async toArray() { return []; },
              };
              return c;
            },
          };
        },
      };
    }
    async close() {}
  }

  return {
    MongoClient: MockMongoClient,
    GridFSBucket: MockGridFSBucket,
    ObjectId: MockObjectId,
  };
});

import {
  hasUriPlaceholder,
  sanitizeMongoError,
  getSanitizedMongoHost,
  getMongoStatus,
  pingMongoDB,
  closeMongoDB,
} from "../../backend/legacy-node/src/database/mongodb";
import { createExpressApp } from "../../backend/legacy-node/src/app";
import { db as dexieDb } from "../../frontend/src/db/database";
import { saveEvidenceLocally, getEvidence } from "../../frontend/src/db/evidenceStorage";
import {
  syncSingleEvidenceToMongo,
  syncPendingEvidenceToMongo,
  removeEvidenceFromMongo,
} from "../../frontend/src/services/mongoImageSyncService";

describe("MongoDB Atlas & GridFS (inspectionImages) Integration Tests", () => {
  const originalUri = process.env.MONGODB_URI;
  const originalDbName = process.env.MONGODB_DB_NAME;
  const originalBucket = process.env.MONGODB_GRIDFS_BUCKET;

  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    const app = createExpressApp();
    await new Promise<void>(resolve => {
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
    await closeMongoDB();
    if (server) {
      await new Promise<void>(resolve => server.close(() => resolve()));
    }
    if (originalUri === undefined) delete process.env.MONGODB_URI;
    else process.env.MONGODB_URI = originalUri;
    if (originalDbName === undefined) delete process.env.MONGODB_DB_NAME;
    else process.env.MONGODB_DB_NAME = originalDbName;
    if (originalBucket === undefined) delete process.env.MONGODB_GRIDFS_BUCKET;
    else process.env.MONGODB_GRIDFS_BUCKET = originalBucket;
  });

  beforeEach(async () => {
    mockGridFiles.clear();
    nextMockId = 1;
    await closeMongoDB();
    await dexieDb.evidence.clear();
    await dexieDb.syncQueue.clear();
    process.env.MONGODB_DB_NAME = "OFF2FIELD";
    process.env.MONGODB_GRIDFS_BUCKET = "inspectionImages";
  });

  describe("1. MongoDB configuration helpers & credential safety", () => {
    it("detects URI placeholders and never exposes passwords in errors or host", () => {
      expect(
        hasUriPlaceholder("mongodb+srv://user:<db_password>@cluster0.abc.mongodb.net/OFF2FIELD")
      ).toBe(true);
      expect(
        hasUriPlaceholder("mongodb+srv://user:realSecret@cluster0.abc.mongodb.net/OFF2FIELD")
      ).toBe(false);

      const sanitized = sanitizeMongoError(
        new Error("Failed connecting to mongodb+srv://mohammedsameer1127_db_user:superSecret@cluster0.abc.mongodb.net/OFF2FIELD")
      );
      expect(sanitized).not.toContain("superSecret");
      expect(sanitized).toContain("***:***@");

      expect(
        getSanitizedMongoHost("mongodb+srv://user:secret@cluster0.xyz12.mongodb.net/OFF2FIELD")
      ).toBe("cluster0.xyz12.mongodb.net");
    });

    it("reports unconfigured cleanly when MONGODB_URI is empty", async () => {
      process.env.MONGODB_URI = "";
      const status = getMongoStatus();
      expect(status.configured).toBe(false);
      expect(status.connected).toBe(false);
      expect(status.dbName).toBe("OFF2FIELD");
      expect(status.bucketName).toBe("inspectionImages");

      const ping = await pingMongoDB();
      expect(ping.ok).toBe(false);
      expect(ping.configured).toBe(false);

      const healthRes = await fetch(`${baseUrl}/api/health`);
      expect(healthRes.status).toBe(200);
      const health = await healthRes.json();
      expect(health.status).toBe("ok");
      expect(health.services.mongodb).toBe("not_configured");
      expect(health.mongodb.dbName).toBe("OFF2FIELD");
      expect(health.mongodb.bucketName).toBe("inspectionImages");

      const mongoRes = await fetch(`${baseUrl}/api/mongodb/status`);
      expect(mongoRes.status).toBe(503);
    });
  });

  describe("2. GridFS inspectionImages upload & retrieval APIs", () => {
    beforeEach(() => {
      process.env.MONGODB_URI = "mongodb+srv://testuser:testpass@cluster0.mock.mongodb.net/OFF2FIELD";
    });

    it("uploads via multipart/form-data, lists, retrieves binary & metadata, and deletes cleanly", async () => {
      const statusRes = await fetch(`${baseUrl}/api/mongodb/status`);
      expect(statusRes.status).toBe(200);
      const statusData = await statusRes.json();
      expect(statusData.ok).toBe(true);
      expect(statusData.connected).toBe(true);
      expect(statusData.bucketName).toBe("inspectionImages");

      const imgBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
      const form = new FormData();
      form.append("image", new Blob([imgBytes], { type: "image/png" }), "oil_gauge.png");
      form.append("evidenceId", "EVD-MONGO-001");
      form.append("inspectionId", "INS-MONGO-100");
      form.append("description", "Transformer oil gauge");

      const uploadRes = await fetch(`${baseUrl}/api/images/upload`, {
        method: "POST",
        body: form,
      });
      expect(uploadRes.status).toBe(201);
      const uploaded = await uploadRes.json();
      expect(uploaded.success).toBe(true);
      expect(uploaded.bucket).toBe("inspectionImages");
      expect(uploaded.evidenceId).toBe("EVD-MONGO-001");
      expect(uploaded.size).toBe(imgBytes.length);
      expect(uploaded.url).toBe(`/api/images/${uploaded.fileId}`);

      // List images filtered by inspectionId
      const listRes = await fetch(`${baseUrl}/api/images?inspectionId=INS-MONGO-100`);
      expect(listRes.status).toBe(200);
      const listData = await listRes.json();
      expect(listData.total).toBe(1);
      expect(listData.data[0].evidenceId).toBe("EVD-MONGO-001");

      // Retrieve binary by ObjectId
      const getRes = await fetch(`${baseUrl}${uploaded.url}`);
      expect(getRes.status).toBe(200);
      expect(getRes.headers.get("content-type")).toBe("image/png");
      const received = Buffer.from(await getRes.arrayBuffer());
      expect(received.equals(imgBytes)).toBe(true);

      // Retrieve binary by Dexie evidenceId
      const byEvRes = await fetch(`${baseUrl}/api/images/evidence/EVD-MONGO-001`);
      expect(byEvRes.status).toBe(200);
      expect(Buffer.from(await byEvRes.arrayBuffer()).equals(imgBytes)).toBe(true);

      // Retrieve metadata JSON
      const metaRes = await fetch(`${baseUrl}/api/images/${uploaded.fileId}/meta`);
      expect(metaRes.status).toBe(200);
      const metaData = await metaRes.json();
      expect(metaData.data.metadata.description).toBe("Transformer oil gauge");

      // Invalid ObjectId returns 400
      const badIdRes = await fetch(`${baseUrl}/api/images/not-an-object-id`);
      expect(badIdRes.status).toBe(400);

      // Delete by evidenceId
      const delRes = await fetch(`${baseUrl}/api/images/evidence/EVD-MONGO-001`, {
        method: "DELETE",
      });
      expect(delRes.status).toBe(200);
      const afterDel = await fetch(`${baseUrl}/api/images/evidence/EVD-MONGO-001`);
      expect(afterDel.status).toBe(404);
    });

    it("supports JSON dataUrl upload and replaces older version for same evidenceId (idempotent retry)", async () => {
      const firstPayload = {
        evidenceId: "EVD-RETRY-01",
        inspectionId: "INS-RETRY-01",
        fileName: "bushing.jpg",
        dataUrl: "data:image/jpeg;base64," + Buffer.from("version-one").toString("base64"),
      };
      const r1 = await fetch(`${baseUrl}/api/images/upload`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(firstPayload),
      });
      expect(r1.status).toBe(201);

      const secondPayload = {
        ...firstPayload,
        dataUrl: "data:image/jpeg;base64," + Buffer.from("version-two").toString("base64"),
      };
      const r2 = await fetch(`${baseUrl}/api/images/upload`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(secondPayload),
      });
      expect(r2.status).toBe(201);

      const listRes = await fetch(`${baseUrl}/api/images?evidenceId=EVD-RETRY-01`);
      const list = await listRes.json();
      expect(list.total).toBe(1);

      const dl = await fetch(`${baseUrl}/api/images/evidence/EVD-RETRY-01`);
      expect(await dl.text()).toBe("version-two");
    });
  });

  describe("3. Dexie offline evidence & MongoDB GridFS sync integration", () => {
    const origFetch = globalThis.fetch;

    beforeEach(() => {
      process.env.MONGODB_URI = "mongodb+srv://testuser:testpass@cluster0.mock.mongodb.net/OFF2FIELD";
      vi.stubGlobal("navigator", { onLine: true });
      // Route relative "/api/..." requests from client service to our live test Express server
      vi.stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === "string" ? input : input.toString();
        return origFetch(url.startsWith("/") ? `${baseUrl}${url}` : url, init);
      });
    });

    afterAll(() => {
      vi.stubGlobal("fetch", origFetch);
    });

    it("syncs local Dexie evidence Blob to GridFS while preserving Firebase dataUrl", async () => {
      const saved = await saveEvidenceLocally({
        id: "EVD-DEXIE-MONGO-1",
        inspectionId: "INS-DEXIE-1",
        fileName: "panel.png",
        fileType: "image/png",
        blob: new Blob([Buffer.from("dexie-image-bytes")], { type: "image/png" }),
        description: "Switchgear panel",
        dataUrl: "https://firebasestorage.googleapis.com/existing-firebase-url",
      });

      expect(saved.syncStatus).toBe("PENDING");

      const batch = await syncPendingEvidenceToMongo("officer-1");
      expect(batch.configured).toBe(true);
      expect(batch.connected).toBe(true);
      expect(batch.uploaded).toBe(1);
      expect(batch.failed).toBe(0);

      const updated = await getEvidence("EVD-DEXIE-MONGO-1");
      expect(updated?.mongoSyncStatus).toBe("SYNCED");
      expect(updated?.mongoFileId).toBeDefined();
      expect(updated?.mongoImageUrl).toBe(`/api/images/${updated?.mongoFileId}`);
      // Existing Firebase URL is preserved
      expect(updated?.dataUrl).toBe("https://firebasestorage.googleapis.com/existing-firebase-url");
      // Local offline Blob is preserved
      expect(updated?.blob.size).toBeGreaterThan(0);

      // Re-running sync skips already-synced image
      const skipped = await syncSingleEvidenceToMongo("EVD-DEXIE-MONGO-1", "officer-1");
      expect(skipped.success).toBe(true);
      expect(skipped.skipped).toBe(true);

      // Cleanup via helper deletes from GridFS
      const removed = await removeEvidenceFromMongo("EVD-DEXIE-MONGO-1");
      expect(removed).toBe(true);
    });
  });
});
