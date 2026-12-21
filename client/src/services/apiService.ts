/**
 * OFF2FIELD Backend API Service
 * Manages HTTP communication between the frontend React application and the Express API server.
 * Operates gracefully with offline fallbacks if the server or network is temporarily unreachable.
 */

export interface BackendHealthResponse {
  status: string;
  application: string;
  version: string;
  uptimeSeconds: number;
  timestamp: string;
  environment: string;
  services: Record<string, string>;
  stats: Record<string, number>;
}

export interface SystemConfigResponse {
  appName: string;
  appTitle: string;
  version: string;
  countryCode: string;
  supportedRegions: string[];
  departments: string[];
  features: Record<string, boolean>;
}

export interface ReportsSummaryResponse {
  overview: {
    totalInspections: number;
    passRatePercentage: number;
    criticalFindingsCount: number;
    averageCompletionMinutes: number;
    totalAssetsMonitored: number;
    totalSubstationsCovered: number;
  };
  categoryHealthBreakdown: Array<{
    category: string;
    total: number;
    operational: number;
    warning: number;
    critical: number;
    complianceScore: string;
  }>;
  recentReports: Array<{
    id: string;
    title: string;
    date: string;
    inspector: string;
    status: string;
  }>;
}

const API_BASE = "/api";

/**
 * Checks connectivity and health of the backend Express API server.
 */
export async function getBackendHealth(): Promise<BackendHealthResponse | null> {
  try {
    const res = await fetch(`${API_BASE}/health`, {
      method: "GET",
      headers: { "Content-Type": "application/json" },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    console.info("[API Service] Backend health check failed (offline or server not yet ready):", err);
    return null;
  }
}

/**
 * Retrieves system configuration and supported region metadata.
 */
export async function getSystemConfig(): Promise<SystemConfigResponse | null> {
  try {
    const res = await fetch(`${API_BASE}/config`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    console.info("[API Service] Failed to load server config:", err);
    return null;
  }
}

/**
 * Fetches the equipment catalog from the backend API.
 */
export async function fetchEquipmentCatalog(params?: {
  category?: string;
  facilityId?: string;
  search?: string;
}): Promise<any[]> {
  try {
    const query = new URLSearchParams();
    if (params?.category && params.category !== "All") query.set("category", params.category);
    if (params?.facilityId) query.set("facilityId", params.facilityId);
    if (params?.search) query.set("search", params.search);

    const url = `${API_BASE}/equipment${query.toString() ? `?${query.toString()}` : ""}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    return json.data || [];
  } catch (err) {
    console.info("[API Service] fetchEquipmentCatalog fallback to local cache:", err);
    return [];
  }
}

/**
 * Fetches details and specifications for a single equipment asset.
 */
export async function fetchEquipmentAsset(code: string): Promise<any | null> {
  try {
    const res = await fetch(`${API_BASE}/equipment/${encodeURIComponent(code)}`);
    if (!res.ok) return null;
    const json = await res.json();
    return json.data || null;
  } catch (err) {
    console.info("[API Service] fetchEquipmentAsset fallback:", err);
    return null;
  }
}

/**
 * Backs up a batch of Dexie local inspections to the backend server store.
 */
export async function backupInspectionsToBackend(
  inspections: any[],
  officerId?: string,
  deviceId?: string
): Promise<{ success: boolean; backedUpCount: number }> {
  try {
    const res = await fetch(`${API_BASE}/inspections/backup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        inspections,
        officerId,
        deviceId,
      }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    console.warn("[API Service] Backend backup failed (will retry on next sync):", err);
    return { success: false, backedUpCount: 0 };
  }
}

/**
 * Pushes a batch of sync queue items to the backend sync gateway.
 */
export async function pushSyncBatchToBackend(
  items: any[],
  userId?: string,
  deviceId?: string
): Promise<{ success: boolean; processed: number }> {
  try {
    const res = await fetch(`${API_BASE}/sync/push`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items,
        userId,
        deviceId,
      }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    console.warn("[API Service] Backend sync push failed:", err);
    return { success: false, processed: 0 };
  }
}

/**
 * Uploads evidence record metadata and payload to the backend server.
 */
export async function uploadEvidenceToBackend(data: {
  evidenceId: string;
  inspectionId: string;
  fileName: string;
  fileType: string;
  dataUrl?: string;
  description?: string;
  location?: any;
}): Promise<{ success: boolean; downloadUrl?: string }> {
  try {
    const res = await fetch(`${API_BASE}/evidence/upload`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    console.warn("[API Service] Evidence upload to backend failed:", err);
    return { success: false };
  }
}

/**
 * Retrieves compliance summary and aggregate metrics.
 */
export async function fetchReportsSummary(): Promise<ReportsSummaryResponse | null> {
  try {
    const res = await fetch(`${API_BASE}/reports/summary`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    console.info("[API Service] fetchReportsSummary fallback:", err);
    return null;
  }
}

/**
 * Requests backend generation of an official compliance inspection report.
 */
export async function generateComplianceReport(
  inspectionId: string,
  title?: string,
  officerName?: string
): Promise<{ success: boolean; report?: any }> {
  try {
    const res = await fetch(`${API_BASE}/reports/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        inspectionId,
        title,
        officerName,
      }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (err) {
    console.warn("[API Service] Generate report failed:", err);
    return { success: false };
  }
}

/**
 * Transmits an audit trail entry to the backend server.
 */
export async function sendServerAuditLog(data: {
  action: string;
  user: string;
  details?: string;
  assetId?: string;
  inspectionId?: string;
}): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE}/audit/log`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    return res.ok;
  } catch {
    return false;
  }
}

// ============================================================================
// MongoDB Atlas & GridFS ("inspectionImages") APIs
// ============================================================================

export interface MongoStatusResponse {
  ok?: boolean;
  configured: boolean;
  connected: boolean;
  dbName: string;
  bucketName: string;
  latencyMs?: number;
  host?: string;
  error?: string;
  message?: string;
}

export interface MongoImageUploadResult {
  success: boolean;
  fileId?: string;
  evidenceId?: string;
  inspectionId?: string;
  fileName?: string;
  contentType?: string;
  size?: number;
  bucket?: string;
  url?: string;
  evidenceUrl?: string;
  uploadedAt?: string;
  error?: string;
  errorCode?: string;
}

export interface MongoImageRecord {
  fileId: string;
  evidenceId?: string;
  inspectionId?: string;
  fileName: string;
  contentType: string;
  size: number;
  bucket: string;
  url: string;
  evidenceUrl?: string;
  uploadedAt: string;
}

/**
 * Checks whether the backend MongoDB Atlas connection is configured and reachable.
 */
export async function getMongoStatus(): Promise<MongoStatusResponse | null> {
  try {
    const res = await fetch(`${API_BASE}/mongodb/status`, {
      method: "GET",
      headers: { "Content-Type": "application/json" },
    });
    const data = await res.json().catch(() => null);
    if (!data) return null;
    return data as MongoStatusResponse;
  } catch (err) {
    console.info("[API Service] MongoDB status check failed (offline or server unreachable):", err);
    return null;
  }
}

/**
 * Uploads an inspection image Blob/File to MongoDB GridFS ("inspectionImages") via multipart/form-data.
 */
export async function uploadEvidenceImageToMongo(params: {
  evidenceId: string;
  inspectionId: string;
  blob: Blob;
  fileName: string;
  fileType?: string;
  description?: string;
  category?: string;
  userId?: string;
  location?: unknown;
}): Promise<MongoImageUploadResult> {
  try {
    const formData = new FormData();
    const mime = params.fileType || params.blob.type || "image/jpeg";
    const file =
      typeof File !== "undefined" && params.blob instanceof File
        ? params.blob
        : new File([params.blob], params.fileName || `${params.evidenceId}.jpg`, { type: mime });

    formData.append("image", file, params.fileName || `${params.evidenceId}.jpg`);
    formData.append("evidenceId", params.evidenceId);
    formData.append("inspectionId", params.inspectionId);
    formData.append("fileName", params.fileName || `${params.evidenceId}.jpg`);
    formData.append("fileType", mime);
    if (params.description) formData.append("description", params.description);
    if (params.category) formData.append("category", params.category);
    if (params.userId) formData.append("userId", params.userId);
    if (params.location !== undefined && params.location !== null) {
      formData.append("location", JSON.stringify(params.location));
    }

    const res = await fetch(`${API_BASE}/images/upload`, {
      method: "POST",
      body: formData,
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        success: false,
        errorCode: data?.error || `HTTP_${res.status}`,
        error: data?.message || data?.error || `HTTP ${res.status}`,
      };
    }

    return {
      success: true,
      ...data,
    };
  } catch (err: any) {
    return {
      success: false,
      errorCode: "NETWORK_ERROR",
      error: err?.message || "Failed to upload image to MongoDB GridFS.",
    };
  }
}

/**
 * Lists image metadata stored in MongoDB GridFS, optionally filtered by inspectionId.
 */
export async function fetchMongoImages(params?: {
  inspectionId?: string;
  evidenceId?: string;
  limit?: number;
}): Promise<MongoImageRecord[]> {
  try {
    const query = new URLSearchParams();
    if (params?.inspectionId) query.set("inspectionId", params.inspectionId);
    if (params?.evidenceId) query.set("evidenceId", params.evidenceId);
    if (params?.limit) query.set("limit", String(params.limit));

    const url = `${API_BASE}/images${query.toString() ? `?${query.toString()}` : ""}`;
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.data) ? data.data : [];
  } catch {
    return [];
  }
}

/**
 * Deletes stored image(s) from MongoDB GridFS for the given Dexie evidenceId.
 */
export async function deleteEvidenceImageFromMongo(evidenceId: string): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE}/images/evidence/${encodeURIComponent(evidenceId)}`, {
      method: "DELETE",
    });
    return res.ok || res.status === 404;
  } catch {
    return false;
  }
}

/**
 * Builds a retrieval URL for an image stored in MongoDB GridFS.
 */
export function getMongoImageUrl(fileId: string): string {
  return `${API_BASE}/images/${encodeURIComponent(fileId)}`;
}

/**
 * Builds a retrieval URL for an image stored in MongoDB GridFS by Dexie evidenceId.
 */
export function getMongoEvidenceImageUrl(evidenceId: string): string {
  return `${API_BASE}/images/evidence/${encodeURIComponent(evidenceId)}`;
}
