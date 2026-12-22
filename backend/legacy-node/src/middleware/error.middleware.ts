import type { Request, Response, NextFunction } from "express";
import { AppError } from "../types/index.js";
import { sanitizeMongoError } from "../utils/sanitize.js";

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: err.code,
      message: err.message,
      ...(err.details ? { details: err.details } : {}),
    });
    return;
  }

  const safeMsg = sanitizeMongoError(err);
  const code = (err as { code?: string } | null)?.code;

  if (code === "MONGODB_NOT_CONFIGURED") {
    res.status(503).json({
      error: "MONGODB_NOT_CONFIGURED",
      message: safeMsg,
    });
    return;
  }

  if (/MongoDB connection failed/i.test(safeMsg)) {
    res.status(503).json({
      error: "MONGODB_UNAVAILABLE",
      message: safeMsg,
    });
    return;
  }

  res.status(500).json({
    error: "INTERNAL_SERVER_ERROR",
    message: process.env.NODE_ENV === "production" ? "An unexpected error occurred." : safeMsg,
  });
}
