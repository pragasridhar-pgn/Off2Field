import type { Request } from "express";
import type { UserRole } from "../../../../shared/constants/roles.js";

export interface AuthTokenPayload {
  sub: string;
  phone: string;
  email?: string | null;
  role: UserRole;
  name?: string;
  iat: number;
  exp: number;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthTokenPayload;
}

export class AppError extends Error {
  statusCode: number;
  code: string;
  details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}
