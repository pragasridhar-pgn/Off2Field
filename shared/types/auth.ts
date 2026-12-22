import type { UserRole } from "../constants/roles";

export type { UserRole };

export interface AppUser {
  uid: string;
  phone: string;
  email?: string | null;
  displayName?: string;
  name?: string;
  role: UserRole;
  employeeId?: string;
  department?: string;
  organizationId?: string;
  organizationName?: string;
  siteId?: string;
  siteName?: string;
  assignedDeviceId?: string;
  status?: string;
  createdAt: string;
  lastLoginAt: string;
  updatedAt?: string;
  lastSyncAt?: string;
  isOfflineUser?: boolean;
}

export interface AuthTokenResponse {
  token: string;
  expiresAt: string;
  user: AppUser;
}
