import { z } from "zod";

export const createInspectionSchema = z.object({
  id: z.string().min(1).max(120).optional(),
  machine: z.string().max(120).optional(),
  site: z.string().max(200).optional(),
  status: z.string().max(40).default("DRAFT"),
  checklist: z.unknown().default([]),
  notes: z.string().max(5000).optional(),
  resolved: z.boolean().default(false),
  submittedAt: z.string().optional(),
  updatedAt: z.string().optional(),
  createdAt: z.string().optional(),
});

export const updateInspectionSchema = createInspectionSchema.partial();

export const createFindingSchema = z.object({
  id: z.string().min(1).max(120).optional(),
  inspectionId: z.string().min(1, "inspectionId is required"),
  assetId: z.string().min(1, "assetId is required"),
  title: z.string().min(1, "title is required").max(300),
  severity: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]),
  location: z.string().max(200).optional(),
  evidenceId: z.string().max(120).optional(),
  remark: z.string().max(2000).default(""),
  status: z.enum(["OPEN", "IN_PROGRESS", "RESOLVED"]).default("OPEN"),
});
