import type { EquipmentAsset } from "../../../../shared/constants/equipmentCatalog.js";

export interface EquipmentDocument extends EquipmentAsset {
  createdAt?: string;
  updatedAt?: string;
}
