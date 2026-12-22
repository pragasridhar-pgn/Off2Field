import { getJwtSecret } from "../../config/env.js";
import { signHmacToken, verifyHmacToken } from "../../utils/crypto.js";
import type { AuthTokenPayload } from "../../types/index.js";
import type { AppUser } from "../../../../../shared/types/auth.js";

const DEFAULT_TOKEN_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export function createAccessToken(
  user: AppUser,
  ttlSeconds = DEFAULT_TOKEN_TTL_SECONDS
): { token: string; expiresAt: string } {
  const nowSec = Math.floor(Date.now() / 1000);
  const expSec = nowSec + ttlSeconds;
  const payload: AuthTokenPayload = {
    sub: user.uid,
    phone: user.phone,
    email: user.email ?? null,
    role: user.role,
    name: user.name || user.displayName,
    iat: nowSec,
    exp: expSec,
  };
  const token = signHmacToken(payload as unknown as Record<string, unknown>, getJwtSecret());
  return {
    token,
    expiresAt: new Date(expSec * 1000).toISOString(),
  };
}

export function verifyAccessToken(token: string): AuthTokenPayload | null {
  return verifyHmacToken<AuthTokenPayload>(token, getJwtSecret());
}
