import { z } from "zod";

export const syncPushSchema = z.object({
  items: z.array(z.record(z.string(), z.unknown())),
  userId: z.string().optional(),
  deviceId: z.string().optional(),
  strategy: z.enum(["LOCAL_WINS", "CLOUD_WINS", "LAST_WRITE_WINS"]).optional(),
});

export const backupInspectionsSchema = z.object({
  inspections: z.array(z.record(z.string(), z.unknown())),
  officerId: z.string().optional(),
  deviceId: z.string().optional(),
});

export const auditLogSchema = z.object({
  action: z.string().min(1, "action is required").max(120),
  user: z.string().min(1, "user is required").max(160),
  assetId: z.string().max(120).optional(),
  inspectionId: z.string().max(120).optional(),
  details: z.string().max(2000).optional(),
  isOffline: z.boolean().optional(),
});
