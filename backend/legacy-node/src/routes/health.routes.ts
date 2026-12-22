import express from "express";
import {
  getHealth,
  getMongoStatusHandler,
  getSystemConfig,
} from "../controllers/health.controller.js";

const router = express.Router();

router.get("/health", getHealth);
router.get("/config", getSystemConfig);
router.get("/mongodb/status", getMongoStatusHandler);

export default router;
