import type { Response, NextFunction } from "express";
import { hasAnyRole, type CanonicalRole } from "../../../../shared/constants/roles.js";
import type { AuthenticatedRequest } from "../types/index.js";

export function requireRole(...allowedRoles: CanonicalRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        error: "UNAUTHORIZED",
        message: "Authentication is required to access this resource.",
      });
      return;
    }

    if (!hasAnyRole(req.user.role, allowedRoles)) {
      res.status(403).json({
        error: "FORBIDDEN",
        message: `Role '${req.user.role}' does not have permission for this operation.`,
      });
      return;
    }

    next();
  };
}
