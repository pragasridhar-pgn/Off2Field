import express from "express";
import {
  listEquipmentHandler,
  getEquipmentHandler,
  createOrUpdateEquipmentHandler,
  deleteEquipmentHandler,
  listFacilitiesHandler,
  listTemplatesHandler,
  getTemplateHandler,
} from "../controllers/equipment.controller.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { requireRole } from "../middleware/rbac.middleware.js";
import { validateBody } from "../middleware/validate.middleware.js";
import { createEquipmentSchema } from "../validators/equipment.validator.js";

export const equipmentRouter = express.Router();
equipmentRouter.get("/", listEquipmentHandler);
equipmentRouter.get("/:code", getEquipmentHandler);
equipmentRouter.post(
  "/",
  requireAuth,
  requireRole("ADMIN", "SUPERVISOR"),
  validateBody(createEquipmentSchema),
  createOrUpdateEquipmentHandler
);
equipmentRouter.delete(
  "/:code",
  requireAuth,
  requireRole("ADMIN"),
  deleteEquipmentHandler
);

export const facilitiesRouter = express.Router();
facilitiesRouter.get("/", listFacilitiesHandler);

export const templatesRouter = express.Router();
templatesRouter.get("/", listTemplatesHandler);
templatesRouter.get("/:equipmentTypeId", getTemplateHandler);
