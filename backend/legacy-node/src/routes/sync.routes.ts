import express from "express";
import { getSyncStatusHandler, syncPushHandler } from "../controllers/sync.controller.js";

const router = express.Router();

router.get("/status", getSyncStatusHandler);
router.post("/push", syncPushHandler);

export default router;
