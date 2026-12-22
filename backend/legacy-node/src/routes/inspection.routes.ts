import express from "express";
import {
  listInspectionsHandler,
  getInspectionHandler,
  createInspectionHandler,
  updateInspectionHandler,
  deleteInspectionHandler,
  backupInspectionsHandler,
  validateInspectionHandler,
  listFindingsHandler,
  createFindingHandler,
} from "../controllers/inspection.controller.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { requireRole } from "../middleware/rbac.middleware.js";
import { validateBody } from "../middleware/validate.middleware.js";
import {
  createInspectionSchema,
  updateInspectionSchema,
  createFindingSchema,
} from "../validators/inspection.validator.js";

const router = express.Router();

router.get("/", listInspectionsHandler);
router.post("/backup", backupInspectionsHandler);
router.post("/validate", validateInspectionHandler);
router.post("/", validateBody(createInspectionSchema), createInspectionHandler);
router.get("/:id", getInspectionHandler);
router.put("/:id", validateBody(updateInspectionSchema), updateInspectionHandler);
router.delete("/:id", requireAuth, requireRole("ADMIN", "SUPERVISOR"), deleteInspectionHandler);
router.get("/:id/findings", listFindingsHandler);
router.post("/:id/findings", validateBody(createFindingSchema), createFindingHandler);

export default router;
