import type { Request, Response, NextFunction } from "express";
import {
  registerUser,
  loginUser,
  getUserById,
  listUsers,
  updateUserRole,
} from "../services/auth/auth.service.js";
import { sendSmsOtp, verifySmsOtp } from "../services/auth/otp.service.js";
import type { AuthenticatedRequest } from "../types/index.js";

export async function registerHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await registerUser(req.body);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function loginHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await loginUser(req.body);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function meHandler(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.user) {
      res.status(401).json({ error: "UNAUTHORIZED", message: "Not authenticated." });
      return;
    }
    const user = await getUserById(req.user.sub);
    if (!user) {
      res.status(404).json({ error: "USER_NOT_FOUND", message: "User record not found." });
      return;
    }
    res.json({ user });
  } catch (err) {
    next(err);
  }
}

export async function listUsersHandler(_req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await listUsers();
    res.json({ total: data.length, data });
  } catch (err) {
    next(err);
  }
}

export async function updateRoleHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await updateUserRole(req.params.uid, req.body.role);
    res.json({ success: true, user });
  } catch (err) {
    next(err);
  }
}

export async function sendOtpHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const result = await sendSmsOtp(req.body?.phone);
    res.json(result);
  } catch (err: any) {
    if (err?.code === "SMS_NOT_CONFIGURED") {
      res.status(501).json({ configured: false, error: err.message });
      return;
    }
    next(err);
  }
}

export function verifyOtpHandler(req: Request, res: Response, next: NextFunction): void {
  try {
    const result = verifySmsOtp(req.body?.phone, req.body?.otp);
    res.json(result);
  } catch (err) {
    next(err);
  }
}
