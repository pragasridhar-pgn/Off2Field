import express from "express";
import {
  getReportsSummaryHandler,
  generateReportHandler,
} from "../controllers/report.controller.js";

const router = express.Router();

router.get("/summary", getReportsSummaryHandler);
router.post("/generate", generateReportHandler);

export default router;
