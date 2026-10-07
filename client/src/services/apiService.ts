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
