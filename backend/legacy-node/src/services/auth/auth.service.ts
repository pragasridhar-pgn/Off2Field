import crypto from "node:crypto";
import { getUsersCollection } from "../../database/collections.js";
import { isMongoConfigured } from "../../config/env.js";
import { toPublicUser, type UserDocument } from "../../models/user.model.js";
import { hashPassword, verifyPassword, validatePasswordStrength } from "./password.service.js";
import { createAccessToken } from "./token.service.js";
import { normalizeIndianPhone } from "../../utils/sanitize.js";
import { recordAuditEvent } from "../audit.service.js";
import { AppError } from "../../types/index.js";
import type { AppUser, AuthTokenResponse, UserRole } from "../../../../../shared/types/auth.js";

function requireMongoForAuth(): void {
  if (!isMongoConfigured()) {
    throw new AppError(
      503,
      "MONGODB_NOT_CONFIGURED",
      "MONGODB_URI is not configured in backend/.env. MongoDB Atlas is required for backend authentication."
    );
  }
}

export async function registerUser(input: {
  phone: string;
  password: string;
  name: string;
  email?: string;
  role?: UserRole;
  employeeId?: string;
  department?: string;
  siteName?: string;
}): Promise<AuthTokenResponse> {
  requireMongoForAuth();

  const check = validatePasswordStrength(input.password);
  if (!check.valid) {
    throw new AppError(400, "WEAK_PASSWORD", check.reason || "Password is too weak.");
  }

  const normalizedPhone = normalizeIndianPhone(input.phone);
  if (!normalizedPhone || normalizedPhone.replace(/\D/g, "").length < 10) {
    throw new AppError(400, "INVALID_PHONE", "Valid 10-digit mobile number is required.");
  }

  const users = await getUsersCollection();
  const existing = await users.findOne({ phone: normalizedPhone });
  if (existing) {
    throw new AppError(409, "USER_EXISTS", "A user with this mobile number already exists.");
  }

  const now = new Date().toISOString();
  const uid = `usr_${crypto.randomBytes(8).toString("hex")}`;
  const doc: UserDocument = {
    uid,
    phone: normalizedPhone,
    email: input.email?.trim().toLowerCase() || null,
    name: input.name.trim(),
    displayName: input.name.trim(),
    role: input.role || "Field Inspector",
    passwordHash: hashPassword(input.password),
    employeeId: input.employeeId?.trim() || `INS-${new Date().getFullYear()}-${normalizedPhone.slice(-4)}`,
    department: input.department?.trim() || "Electrical Inspectorate Division",
    organizationName: "OFF2FIELD Operations",
    siteName: input.siteName?.trim() || "Substation A",
    status: "Active",
    createdAt: now,
    lastLoginAt: now,
    updatedAt: now,
  };

  await users.insertOne(doc);
  const publicUser = toPublicUser(doc);
  const { token, expiresAt } = createAccessToken(publicUser);

  await recordAuditEvent({
    action: "USER_REGISTERED",
    user: publicUser.name || publicUser.uid,
    details: `Registered MongoDB user ${publicUser.uid} with role ${publicUser.role}.`,
  });

  return { token, expiresAt, user: publicUser };
}

export async function loginUser(input: {
  phone?: string;
  email?: string;
  password: string;
}): Promise<AuthTokenResponse> {
  requireMongoForAuth();

  const users = await getUsersCollection();
  let userDoc: UserDocument | null = null;

  if (input.phone) {
    const normalizedPhone = normalizeIndianPhone(input.phone);
    userDoc = await users.findOne({ phone: normalizedPhone });
  } else if (input.email) {
    userDoc = await users.findOne({ email: input.email.trim().toLowerCase() });
  }

  if (!userDoc || !verifyPassword(input.password, userDoc.passwordHash)) {
    throw new AppError(401, "INVALID_CREDENTIALS", "Mobile number/email or password is incorrect.");
  }

  const now = new Date().toISOString();
  await users.updateOne(
    { uid: userDoc.uid },
    { $set: { lastLoginAt: now, updatedAt: now } }
  );

  const publicUser = toPublicUser({ ...userDoc, lastLoginAt: now, updatedAt: now });
  const { token, expiresAt } = createAccessToken(publicUser);

  await recordAuditEvent({
    action: "USER_LOGIN",
    user: publicUser.name || publicUser.uid,
    details: `Authenticated user ${publicUser.uid} (${publicUser.role}).`,
  });

  return { token, expiresAt, user: publicUser };
}

export async function getUserById(uid: string): Promise<AppUser | null> {
  requireMongoForAuth();
  const users = await getUsersCollection();
  const doc = await users.findOne({ uid });
  return doc ? toPublicUser(doc) : null;
}

export async function listUsers(): Promise<AppUser[]> {
  requireMongoForAuth();
  const users = await getUsersCollection();
  const docs = await users.find({}).limit(500).toArray();
  return docs.map(toPublicUser);
}

export async function updateUserRole(uid: string, role: UserRole): Promise<AppUser> {
  requireMongoForAuth();
  const users = await getUsersCollection();
  const now = new Date().toISOString();
  const updated = await users.findOneAndUpdate(
    { uid },
    { $set: { role, updatedAt: now } },
    { returnDocument: "after" }
  );
  if (!updated) {
    throw new AppError(404, "USER_NOT_FOUND", `User '${uid}' not found.`);
  }
  const publicUser = toPublicUser(updated);
  await recordAuditEvent({
    action: "USER_ROLE_UPDATED",
    user: uid,
    details: `Updated role for ${uid} to ${role}.`,
  });
  return publicUser;
}
