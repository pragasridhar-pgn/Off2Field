import { z } from "zod";

export const createEquipmentSchema = z.object({
  id: z.string().min(1).max(120).optional(),
  assetCode: z.string().min(1, "assetCode is required").max(60),
  name: z.string().min(1, "name is required").max(200),
  category: z.string().min(1).max(100),
  equipmentTypeId: z.string().min(1).max(100),
  facilityId: z.string().min(1).max(100),
  manufacturer: z.string().max(160).optional(),
  serialNumber: z.string().max(120).optional(),
  locationName: z.string().max(200).optional(),
  healthStatus: z.string().max(60).optional(),
  qrCode: z.string().max(120).optional(),
});

export const updateEquipmentSchema = createEquipmentSchema.partial();
