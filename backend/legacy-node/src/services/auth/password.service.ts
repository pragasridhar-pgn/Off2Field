export { hashPassword, verifyPassword } from "../../utils/crypto.js";

export function validatePasswordStrength(password: string): { valid: boolean; reason?: string } {
  if (!password || password.trim().length < 6) {
    return { valid: false, reason: "Password must be at least 6 characters long." };
  }
  return { valid: true };
}
