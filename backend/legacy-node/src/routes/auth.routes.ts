import express from "express";
import {
  registerHandler,
  loginHandler,
  meHandler,
  listUsersHandler,
  updateRoleHandler,
  sendOtpHandler,
  verifyOtpHandler,
} from "../controllers/auth.controller.js";
import { requireAuth } from "../middleware/auth.middleware.js";
import { requireRole } from "../middleware/rbac.middleware.js";
import { validateBody } from "../middleware/validate.middleware.js";
import {
  registerUserSchema,
  loginSchema,
  updateUserRoleSchema,
} from "../validators/auth.validator.js";

const router = express.Router();

router.post("/register", validateBody(registerUserSchema), registerHandler);
router.post("/login", validateBody(loginSchema), loginHandler);
router.get("/me", requireAuth, meHandler);
router.get("/users", requireAuth, requireRole("ADMIN", "SUPERVISOR"), listUsersHandler);
router.patch(
  "/users/:uid/role",
  requireAuth,
  requireRole("ADMIN"),
  validateBody(updateUserRoleSchema),
  updateRoleHandler
);

// SMS OTP endpoints (Twilio / Fast2SMS gateway)
router.post("/send-otp", sendOtpHandler);
router.post("/verify-otp", verifyOtpHandler);

export default router;
