import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  normalizePhoneNumber,
  getCachedUser,
  cacheUser,
  getCurrentUser,
  type AppUser,
} from "../../../frontend/src/services/authService";

// Mock localStorage
const mockStorage = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => mockStorage.get(k) || null,
  setItem: (k: string, v: string) => mockStorage.set(k, v),
  removeItem: (k: string) => mockStorage.delete(k),
  clear: () => mockStorage.clear(),
});

describe("Firebase Phone OTP Authentication & Session Tests", () => {
  beforeEach(() => {
    mockStorage.clear();
  });

  describe("1. Phone Number Normalization", () => {
    it("Normalizes 10-digit Indian numbers to E.164 format (+91)", () => {
      expect(normalizePhoneNumber("9876543210")).toBe("+919876543210");
      expect(normalizePhoneNumber("98765 43210")).toBe("+919876543210");
      expect(normalizePhoneNumber("09876543210")).toBe("+919876543210");
    });

    it("Preserves international numbers with existing country code", () => {
      expect(normalizePhoneNumber("+15551234567")).toBe("+15551234567");
      expect(normalizePhoneNumber("+44 7911 123456")).toBe("+447911123456");
      expect(normalizePhoneNumber("+971 50 123 4567")).toBe("+971501234567");
    });

    it("Handles empty and edge-case inputs gracefully", () => {
      expect(normalizePhoneNumber("")).toBe("");
    });
  });

  describe("2. Persistent Offline Session Management", () => {
    it("Caches authenticated user and restores offline session without OTP prompt", () => {
      const now = new Date().toISOString();
      const testUser: AppUser = {
        uid: "TEST-FB-UID-999",
        phone: "+919876543210",
        name: "Field Officer",
        displayName: "Field Officer",
        role: "inspector",
        createdAt: now,
        lastLoginAt: now,
      };

      cacheUser(testUser);
      const cached = getCachedUser();
      expect(cached).not.toBeNull();
      expect(cached?.uid).toBe("TEST-FB-UID-999");
      expect(cached?.phone).toBe("+919876543210");
      expect(cached?.role).toBe("inspector");

      const current = getCurrentUser();
      expect(current?.uid).toBe("TEST-FB-UID-999");
    });

    it("Clears cached session on signOut", () => {
      const now = new Date().toISOString();
      const testUser: AppUser = {
        uid: "TEST-FB-UID-999",
        phone: "+919876543210",
        role: "inspector",
        createdAt: now,
        lastLoginAt: now,
      };

      cacheUser(testUser);
      expect(getCachedUser()).not.toBeNull();

      cacheUser(null);
      expect(getCachedUser()).toBeNull();
    });
  });

  describe("3. Indian Mobile Number & Password Verification Login", () => {
    it("Authenticates registered government officer with correct password", async () => {
      const user = await import("../../../frontend/src/services/authService").then(m => m.signInWithPhonePassword("9842635574", "123456"));
      expect(user).toBeDefined();
      expect(user.phone).toBe("+919842635574");
      expect(user.name).toBe("Mohammed Sameer");
      expect(user.role).toBe("Field Inspector");
    });

    it("Denies access when incorrect password is provided", async () => {
      await expect(
        import("../../../frontend/src/services/authService").then(m => m.signInWithPhonePassword("9842635574", "wrong"))
      ).rejects.toThrow();
    });

    it("Rejects unregistered phone numbers", async () => {
      await expect(
        import("../../../frontend/src/services/authService").then(m => m.signInWithPhonePassword("9999999999", "123456"))
      ).rejects.toThrow("Mobile number or password is incorrect.");
    });
  });

  describe("4. Forgot Password SMS OTP Generation, Verification & Credential Storage", () => {
    it("Rejects OTP generation when offline", async () => {
      vi.stubGlobal("navigator", { onLine: false });
      const { requestPasswordResetOtp } = await import("../../../frontend/src/services/authService");
      await expect(requestPasswordResetOtp("9842635574")).rejects.toThrow(
        "You are offline. Connect to the internet to receive an SMS OTP on your mobile number."
      );
      vi.stubGlobal("navigator", { onLine: true });
    });

    it("Rejects OTP generation for unregistered mobile numbers", async () => {
      vi.stubGlobal("navigator", { onLine: true });
      const { requestPasswordResetOtp } = await import("../../../frontend/src/services/authService");
      await expect(requestPasswordResetOtp("9999999999")).rejects.toThrow(
        "Mobile number is not registered in the officer directory."
      );
    });

    it("Sends SMS OTP, verifies it, stores new password, and authenticates with new credentials", async () => {
      vi.stubGlobal("navigator", { onLine: true });
      const sentOtp = "482913";
      vi.stubGlobal(
        "fetch",
        vi.fn(async (url: string, init?: RequestInit) => {
          if (String(url).includes("/api/auth/send-otp")) {
            return new Response(
              JSON.stringify({ success: true, phone: "+919842635574", expiresInSeconds: 300 }),
              { status: 200, headers: { "Content-Type": "application/json" } }
            );
          }
          if (String(url).includes("/api/auth/verify-otp")) {
            const body = JSON.parse(String(init?.body || "{}"));
            if (body.otp === sentOtp) {
              return new Response(
                JSON.stringify({ verified: true, phone: "+919842635574" }),
                { status: 200, headers: { "Content-Type": "application/json" } }
              );
            }
            return new Response(
              JSON.stringify({ error: "Invalid OTP. Please check the code and try again." }),
              { status: 400, headers: { "Content-Type": "application/json" } }
            );
          }
          return new Response("{}", { status: 404 });
        })
      );

      const {
        requestPasswordResetOtp,
        verifyPasswordResetOtp,
        resetPasswordWithOtp,
        signInWithPhonePassword,
      } = await import("../../../frontend/src/services/authService");

      const otpResult = await requestPasswordResetOtp("9842635574");
      expect(otpResult.phone).toBe("+919842635574");
      expect(otpResult.mode).toBe("sms-gateway");

      // Wrong SMS OTP fails
      await expect(verifyPasswordResetOtp("9842635574", "000000")).rejects.toThrow(
        "Invalid OTP"
      );

      // Correct SMS OTP succeeds
      const verifyResult = await verifyPasswordResetOtp("9842635574", sentOtp);
      expect(verifyResult.verified).toBe(true);

      // Mismatched passwords fail
      await expect(
        resetPasswordWithOtp("9842635574", "newpass123", "different")
      ).rejects.toThrow("Passwords do not match.");

      // Save new password
      const resetResult = await resetPasswordWithOtp("9842635574", "newpass123", "newpass123");
      expect(resetResult.success).toBe(true);

      // Verify local sign-in with updated credentials (offline-capable)
      vi.stubGlobal("navigator", { onLine: false });

      // Old password no longer works
      await expect(signInWithPhonePassword("9842635574", "123456")).rejects.toThrow(
        "Mobile number or password is incorrect."
      );

      // New password works
      const user = await signInWithPhonePassword("9842635574", "newpass123");
      expect(user.phone).toBe("+919842635574");
      expect(user.name).toBe("Mohammed Sameer");

      vi.unstubAllGlobals();
      vi.stubGlobal("localStorage", {
        getItem: (k: string) => mockStorage.get(k) || null,
        setItem: (k: string, v: string) => mockStorage.set(k, v),
        removeItem: (k: string) => mockStorage.delete(k),
        clear: () => mockStorage.clear(),
      });
    });

    it("Prevents resetting password without OTP verification", async () => {
      const { resetPasswordWithOtp } = await import("../../../frontend/src/services/authService");
      await expect(
        resetPasswordWithOtp("9876543210", "newpass123", "newpass123")
      ).rejects.toThrow("Please verify your mobile OTP before creating a new password.");
    });
  });
});
