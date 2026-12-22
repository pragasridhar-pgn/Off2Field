import type { Request, Response, NextFunction } from "express";

export function apiRequestLogger(req: Request, _res: Response, next: NextFunction): void {
  if (req.path.startsWith("/api")) {
    console.log(`[API ${req.method}] ${req.path} - ${new Date().toISOString()}`);
  }
  next();
}
