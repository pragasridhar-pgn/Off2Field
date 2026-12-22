export interface ApiErrorResponse {
  error: string;
  message: string;
  details?: unknown;
}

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

export interface HealthResponse {
  status: string;
  application: string;
  version: string;
  uptimeSeconds: number;
  timestamp: string;
  environment: string;
  services: Record<string, string>;
  stats: Record<string, number>;
  mongodb?: {
    configured: boolean;
    connected: boolean;
    dbName: string;
    bucketName: string;
  };
}
