import express from "express";
import {
  listAuditLogsHandler,
  createAuditLogHandler,
} from "../controllers/audit.controller.js";

const router = express.Router();

router.get("/logs", listAuditLogsHandler);
router.post("/log", createAuditLogHandler);

export default router;
