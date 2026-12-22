import { hasUriPlaceholder } from "../config/env.js";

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
 * Sanitizes uploaded filenames for GridFS storage and Content-Disposition headers.
 */
export function sanitizeFileName(raw: string): string {
  const trimmed = (raw || "inspection_image.jpg").trim();
  const base = trimmed.replace(/[/\\]/g, "_").replace(/[^\w.\-]/g, "_");
  return base.slice(0, 180) || "inspection_image.jpg";
}

/**
 * Converts a data URL or raw base64 string into a binary Buffer + MIME type.
 */
export function parseDataUrlToBuffer(
  dataUrl: string,
  fallbackMime = "image/jpeg"
): { buffer: Buffer; contentType: string } {
  const trimmed = dataUrl.trim();
  const dataUrlMatch = trimmed.match(/^data:([^;,]+)?(;base64)?,([\s\S]*)$/);
  if (dataUrlMatch) {
    const contentType = (dataUrlMatch[1] || fallbackMime).toLowerCase().trim();
    const isBase64 = Boolean(dataUrlMatch[2]);
    const payload = dataUrlMatch[3] || "";
    const buffer = isBase64
      ? Buffer.from(payload, "base64")
      : Buffer.from(decodeURIComponent(payload), "utf8");
    return { buffer, contentType };
  }
  return {
    buffer: Buffer.from(trimmed, "base64"),
    contentType: fallbackMime.toLowerCase().trim(),
  };
}

/**
 * Normalizes phone numbers to Indian E.164 format (+91XXXXXXXXXX).
 */
export function normalizeIndianPhone(raw: string): string {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.length === 10) return `+91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return `+${digits}`;
  if (String(raw).trim().startsWith("+")) return String(raw).trim().replace(/[\s\-()]/g, "");
  return digits ? `+91${digits.slice(-10)}` : "";
}
