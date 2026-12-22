import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let envLoaded = false;
let ephemeralJwtSecret: string | null = null;

/**
 * Loads backend environment variables from backend/.env (preferred),
 * falling back to legacy server/.env and root .env without overriding process.env.
 */
export function loadServerEnv(): void {
  if (envLoaded) return;
  envLoaded = true;

  const candidates = [
    path.resolve(process.cwd(), "backend", ".env"),
    path.resolve(__dirname, "..", "..", "..", ".env"),
    path.resolve(process.cwd(), "server", ".env"),
    path.resolve(process.cwd(), ".env"),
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

loadServerEnv();

export interface MongoConfig {
  uri: string;
  dbName: string;
  bucketName: string;
}

export function getMongoConfig(): MongoConfig {
  loadServerEnv();
  return {
    uri: (process.env.MONGODB_URI || "").trim(),
    dbName: (process.env.MONGODB_DB_NAME || "OFF2FIELD").trim() || "OFF2FIELD",
    bucketName: (process.env.MONGODB_GRIDFS_BUCKET || "inspectionImages").trim() || "inspectionImages",
  };
}

export function hasUriPlaceholder(uri: string): boolean {
  if (!uri) return false;
  return /<[^>]+>|YOUR_PASSWORD|YOUR_CLUSTER|CHANGEME/i.test(uri);
}

export function isMongoConfigured(): boolean {
  const { uri } = getMongoConfig();
  return Boolean(uri) && !hasUriPlaceholder(uri);
}

export function getJwtSecret(): string {
  loadServerEnv();
  const configured = (process.env.JWT_SECRET || "").trim();
  if (configured.length >= 16) {
    return configured;
  }
  if (!ephemeralJwtSecret) {
    ephemeralJwtSecret = crypto.randomBytes(32).toString("hex");
    if (process.env.NODE_ENV === "production") {
      console.warn(
        "[OFF2FIELD Auth] JWT_SECRET is not set in backend/.env. Using an ephemeral runtime secret; tokens will reset on restart."
      );
    }
  }
  return ephemeralJwtSecret;
}

export function getServerPort(): number {
  loadServerEnv();
  return parseInt(process.env.PORT || "5000", 10);
}
