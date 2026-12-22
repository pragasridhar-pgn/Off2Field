import { MongoClient, GridFSBucket, type Db } from "mongodb";
import {
  getMongoConfig,
  hasUriPlaceholder,
  isMongoConfigured,
  loadServerEnv,
  type MongoConfig,
} from "../config/env.js";
import { getSanitizedMongoHost, sanitizeMongoError } from "../utils/sanitize.js";
import { ensureAllIndexes } from "./indexes.js";

export { getMongoConfig, hasUriPlaceholder, isMongoConfigured, loadServerEnv };
export { getSanitizedMongoHost, sanitizeMongoError };
export type { MongoConfig };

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
 * Establishes or reuses a pooled MongoDB Atlas connection and initializes the GridFS bucket.
 */
export async function connectToMongoDB(): Promise<MongoConnectionBundle> {
  const config = getMongoConfig();

  if (!config.uri) {
    const msg = "MONGODB_URI is not set. Add your MongoDB Atlas connection string to backend/.env.";
    lastError = msg;
    const error = new Error(msg) as Error & { code?: string };
    error.code = "MONGODB_NOT_CONFIGURED";
    throw error;
  }

  if (hasUriPlaceholder(config.uri)) {
    const msg = "MONGODB_URI still contains a placeholder. Replace it with your real MongoDB Atlas connection string in backend/.env.";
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
      if (!indexesEnsured) {
        await ensureAllIndexes(db, config.bucketName);
        indexesEnsured = true;
      }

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

export async function getMongoDb(): Promise<Db> {
  const { db } = await connectToMongoDB();
  return db;
}

export async function getInspectionImagesBucket(): Promise<GridFSBucket> {
  const { bucket } = await connectToMongoDB();
  return bucket;
}

export function getMongoStatus(): MongoStatus {
  const config = getMongoConfig();
  const placeholder = hasUriPlaceholder(config.uri);
  const configured = Boolean(config.uri) && !placeholder;
  const connected = Boolean(cachedClient && cachedDb && cachedBucket && configured && cachedUri === config.uri);

  let message = "MongoDB Atlas is connected and ready.";
  if (!config.uri) {
    message = "MONGODB_URI is not configured yet in backend/.env.";
  } else if (placeholder) {
    message = "MONGODB_URI contains placeholder text. Please set your real connection string in backend/.env.";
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
        ? "MONGODB_URI is not configured yet in backend/.env."
        : "MONGODB_URI still contains placeholder text in backend/.env.",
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
