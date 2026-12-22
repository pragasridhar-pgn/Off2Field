import type { AppUser, UserRole } from "../../../../shared/types/auth.js";

export interface UserDocument {
  uid: string;
  phone: string;
  email?: string | null;
  name: string;
  displayName?: string;
  role: UserRole;
  passwordHash: string;
  employeeId?: string;
  department?: string;
  organizationId?: string;
  organizationName?: string;
  siteId?: string;
  siteName?: string;
  assignedDeviceId?: string;
  status: string;
  createdAt: string;
  lastLoginAt: string;
  updatedAt: string;
}

export function toPublicUser(doc: UserDocument): AppUser {
  const { passwordHash: _omitted, ...safe } = doc;
  return {
    uid: safe.uid,
    phone: safe.phone,
    email: safe.email ?? null,
    name: safe.name,
    displayName: safe.displayName || safe.name,
    role: safe.role,
    employeeId: safe.employeeId,
    department: safe.department,
    organizationId: safe.organizationId,
    organizationName: safe.organizationName,
    siteId: safe.siteId,
    siteName: safe.siteName,
    assignedDeviceId: safe.assignedDeviceId,
    status: safe.status,
    createdAt: safe.createdAt,
    lastLoginAt: safe.lastLoginAt,
    updatedAt: safe.updatedAt,
  };
}
