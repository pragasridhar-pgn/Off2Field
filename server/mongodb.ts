import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { MongoClient, GridFSBucket, type Db } from "mongodb";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let envLoaded = false;

/**
 * Loads backend environment variables from server/.env (preferred) and root .env (fallback)
 * without overriding variables already present in process.env.
 */
export function loadServerEnv(): void {
  if (envLoaded) return;
  envLoaded = true;

  const candidates = [
    path.resolve(process.cwd(), "server", ".env"),
    path.resolve(__dirname, ".env"),
    path.resolve(__dirname, "..", "server", ".env"),
    path.resolve(process.cwd(), ".env"),
    path.resolve(__dirname, "..", ".env"),
  ];

  const seen = new Set<string>();
  for (const envPath of candidates) {
    const normalized = path.normalize(envPath);
    if (seen.has(normalized)) continue;
    seen.add(normalized);

    if (fs.existsSync(normalized)) {
      dotenv.config({ path: normalized, override: false });
    }
  }
}

// Load immediately on module import so all consumers see server/.env values
loadServerEnv();

export interface MongoConfig {
  uri: string;
  dbName: string;
  bucketName: string;
}

export interface MongoConnectionBundle {
  client: MongoClient;
  db: Db;
  bucket: GridFSBucket;
  config: MongoConfig;
}

export interface MongoStatus {
  configured: boolean;
  connected: boolean;
  hasPlaceholder: boolean;
  dbName: string;
  bucketName: string;
  lastConnectedAt: string | null;
  lastError: string | null;
  message: string;
}

export interface MongoPingResult {
  ok: boolean;
  configured: boolean;
  connected: boolean;
  dbName: string;
  bucketName: string;
  latencyMs?: number;
  host?: string;
  error?: string;
}

let cachedClient: MongoClient | null = null;
let cachedDb: Db | null = null;
let cachedBucket: GridFSBucket | null = null;
let cachedUri = "";
let cachedDbName = "";
let cachedBucketName = "";
let connectPromise: Promise<MongoConnectionBundle> | null = null;
let indexesEnsured = false;
let lastConnectedAt: string | null = null;
let lastError: string | null = null;

/**
 * Reads active MongoDB configuration from environment variables.
 */
export function getMongoConfig(): MongoConfig {
  loadServerEnv();
  return {
    uri: (process.env.MONGODB_URI || "").trim(),
    dbName: (process.env.MONGODB_DB_NAME || "OFF2FIELD").trim() || "OFF2FIELD",
    bucketName: (process.env.MONGODB_GRIDFS_BUCKET || "inspectionImages").trim() || "inspectionImages",
  };
}

/**
 * Detects unfilled template placeholders so we never attempt to connect with fake values.
 */
export function hasUriPlaceholder(uri: string): boolean {
  if (!uri) return false;
  return /<[^>]+>|YOUR_PASSWORD|YOUR_CLUSTER|CHANGEME/i.test(uri);
}

/**
 * Returns true when a non-placeholder MongoDB connection string is configured.
 */
export function isMongoConfigured(): boolean {
  const { uri } = getMongoConfig();
  return Boolean(uri) && !hasUriPlaceholder(uri);
}

/**
 * Strips any MongoDB URI credentials from error messages before logging or returning to clients.
 */
export function sanitizeMongoError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? "Unknown MongoDB error");
  return raw
    .replace(/mongodb(\+srv)?:\/\/[^@\s]+@/gi, "mongodb$1://***:***@")
    .replace(/password=[^&\s]+/gi, "password=***");
}

/**
 * Extracts only the sanitized cluster hostname (no username or password) for diagnostics.
 */
export function getSanitizedMongoHost(uri: string): string | undefined {
  if (!uri || hasUriPlaceholder(uri)) return undefined;
  const match = uri.match(/mongodb(?:\+srv)?:\/\/(?:[^@/]+@)?([^/?]+)/i);
  return match?.[1];
}

/**
 * Ensures helpful indexes exist on the GridFS files collection for fast evidence/inspection lookups.
 */
async function ensureGridFSIndexes(db: Db, bucketName: string): Promise<void> {
  if (indexesEnsured) return;
  try {
    const filesCol = db.collection(`${bucketName}.files`);
    await Promise.all([
      filesCol.createIndex({ "metadata.evidenceId": 1 }),
      filesCol.createIndex({ "metadata.inspectionId": 1 }),
      filesCol.createIndex({ uploadDate: -1 }),
    ]);
    indexesEnsured = true;
  } catch (err) {
    // Non-fatal: reads/writes still work even if user role lacks index creation privileges
    console.warn("[MongoDB] Could not ensure GridFS indexes:", sanitizeMongoError(err));
  }
}

/**
 * Establishes or reuses a pooled MongoDB Atlas connection and initializes the GridFS bucket.
 */
export async function connectToMongoDB(): Promise<MongoConnectionBundle> {
  const config = getMongoConfig();

  if (!config.uri) {
    const msg = "MONGODB_URI is not set. Add your MongoDB Atlas connection string to server/.env.";
    lastError = msg;
    const error = new Error(msg) as Error & { code?: string };
    error.code = "MONGODB_NOT_CONFIGURED";
    throw error;
  }

  if (hasUriPlaceholder(config.uri)) {
    const msg = "MONGODB_URI still contains a placeholder. Replace it with your real MongoDB Atlas connection string in server/.env.";
    lastError = msg;
    const error = new Error(msg) as Error & { code?: string };
    error.code = "MONGODB_NOT_CONFIGURED";
    throw error;
  }

  const configMatches =
    cachedClient &&
    cachedDb &&
    cachedBucket &&
    cachedUri === config.uri &&
    cachedDbName === config.dbName &&
    cachedBucketName === config.bucketName;

  if (configMatches && cachedClient && cachedDb && cachedBucket) {
    return { client: cachedClient, db: cachedDb, bucket: cachedBucket, config };
  }

  if (connectPromise) {
    return connectPromise;
  }

  connectPromise = (async () => {
    try {
      // Close stale client if config changed
      if (cachedClient && cachedUri !== config.uri) {
        await cachedClient.close().catch(() => {});
        cachedClient = null;
        cachedDb = null;
        cachedBucket = null;
        indexesEnsured = false;
      }

      const client =
        cachedClient && cachedUri === config.uri
          ? cachedClient
          : new MongoClient(config.uri, {
              maxPoolSize: 10,
              minPoolSize: 0,
              serverSelectionTimeoutMS: 8000,
              connectTimeoutMS: 8000,
            });

      if (client !== cachedClient) {
        await client.connect();
      }

      const db = client.db(config.dbName);
      const bucket = new GridFSBucket(db, { bucketName: config.bucketName });

      await db.command({ ping: 1 });
      await ensureGridFSIndexes(db, config.bucketName);

      cachedClient = client;
      cachedDb = db;
      cachedBucket = bucket;
      cachedUri = config.uri;
      cachedDbName = config.dbName;
      cachedBucketName = config.bucketName;
      lastConnectedAt = new Date().toISOString();
      lastError = null;

      console.info(
        `[MongoDB] Connected to database "${config.dbName}" (GridFS bucket: "${config.bucketName}")`
      );

      return { client, db, bucket, config };
    } catch (err) {
      const safeMessage = sanitizeMongoError(err);
      lastError = safeMessage;
      cachedClient = null;
      cachedDb = null;
      cachedBucket = null;
      indexesEnsured = false;
      throw new Error(`MongoDB connection failed: ${safeMessage}`);
    } finally {
      connectPromise = null;
    }
  })();

  return connectPromise;
}

/**
 * Returns the active MongoDB Database instance (connects lazily if needed).
 */
export async function getMongoDb(): Promise<Db> {
  const { db } = await connectToMongoDB();
  return db;
}

/**
 * Returns the reusable GridFSBucket named "inspectionImages" (or MONGODB_GRIDFS_BUCKET).
 */
export async function getInspectionImagesBucket(): Promise<GridFSBucket> {
  const { bucket } = await connectToMongoDB();
  return bucket;
}

/**
 * Returns synchronous connection diagnostics without triggering a network call or leaking secrets.
 */
export function getMongoStatus(): MongoStatus {
  const config = getMongoConfig();
  const placeholder = hasUriPlaceholder(config.uri);
  const configured = Boolean(config.uri) && !placeholder;
  const connected = Boolean(cachedClient && cachedDb && cachedBucket && configured && cachedUri === config.uri);

  let message = "MongoDB Atlas is connected and ready.";
  if (!config.uri) {
    message = "MONGODB_URI is not configured yet in server/.env.";
  } else if (placeholder) {
    message = "MONGODB_URI contains placeholder text. Please set your real connection string in server/.env.";
  } else if (!connected) {
    message = lastError ? `Disconnected: ${lastError}` : "Configured; connection will initialize on first request.";
  }

  return {
    configured,
    connected,
    hasPlaceholder: placeholder,
    dbName: config.dbName,
    bucketName: config.bucketName,
    lastConnectedAt,
    lastError,
    message,
  };
}

/**
 * Actively pings MongoDB Atlas and returns sanitized latency and status metrics.
 */
export async function pingMongoDB(): Promise<MongoPingResult> {
  const config = getMongoConfig();
  const placeholder = hasUriPlaceholder(config.uri);

  if (!config.uri || placeholder) {
    return {
      ok: false,
      configured: false,
      connected: false,
      dbName: config.dbName,
      bucketName: config.bucketName,
      error: !config.uri
        ? "MONGODB_URI is not configured yet in server/.env."
        : "MONGODB_URI still contains placeholder text in server/.env.",
    };
  }

  const start = Date.now();
  try {
    const { db } = await connectToMongoDB();
    await db.command({ ping: 1 });
    return {
      ok: true,
      configured: true,
      connected: true,
      dbName: config.dbName,
      bucketName: config.bucketName,
      latencyMs: Date.now() - start,
      host: getSanitizedMongoHost(config.uri),
    };
  } catch (err) {
    const safeMsg = sanitizeMongoError(err);
    return {
      ok: false,
      configured: true,
      connected: false,
      dbName: config.dbName,
      bucketName: config.bucketName,
      host: getSanitizedMongoHost(config.uri),
      error: safeMsg,
    };
  }
}

/**
 * Gracefully closes the pooled MongoDB connection and clears cached state.
 */
export async function closeMongoDB(): Promise<void> {
  const client = cachedClient;
  cachedClient = null;
  cachedDb = null;
  cachedBucket = null;
  cachedUri = "";
  cachedDbName = "";
  cachedBucketName = "";
  indexesEnsured = false;
  connectPromise = null;

  if (client) {
    await client.close().catch(() => {});
  }
}
