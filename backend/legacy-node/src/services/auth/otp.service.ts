import crypto from "node:crypto";
import { recordAuditEvent } from "../audit.service.js";
import { normalizeIndianPhone } from "../../utils/sanitize.js";
import { AppError } from "../../types/index.js";

const serverOtpStore = new Map<
  string,
  { code: string; expiresAt: number; attempts: number }
>();

export async function sendSmsOtp(rawPhone: string): Promise<{
  success: boolean;
  phone: string;
  expiresInSeconds: number;
}> {
  const digits = String(rawPhone || "").replace(/\D/g, "");
  const localTen = digits.length >= 10 ? digits.slice(-10) : "";
  if (localTen.length !== 10) {
    throw new AppError(400, "INVALID_PHONE", "Valid 10-digit mobile number is required.");
  }
  const normalizedPhone = normalizeIndianPhone(localTen);

  const twilioSid = process.env.TWILIO_ACCOUNT_SID;
  const twilioToken = process.env.TWILIO_AUTH_TOKEN;
  const twilioFrom = process.env.TWILIO_PHONE_NUMBER;
  const fast2smsKey = process.env.FAST2SMS_API_KEY;

  if (!twilioSid && !fast2smsKey) {
    throw new AppError(
      501,
      "SMS_NOT_CONFIGURED",
      "Server SMS gateway is not configured."
    );
  }

  const otpCode = String(crypto.randomInt(100000, 1000000));
  const expiresAt = Date.now() + 5 * 60 * 1000;
  serverOtpStore.set(normalizedPhone, { code: otpCode, expiresAt, attempts: 0 });

  try {
    if (twilioSid && twilioToken && twilioFrom) {
      const authHeader = Buffer.from(`${twilioSid}:${twilioToken}`).toString("base64");
      const body = new URLSearchParams({
        To: normalizedPhone,
        From: twilioFrom,
        Body: `OFF2FIELD: Your password reset OTP is ${otpCode}. Valid for 5 minutes.`,
      });
      const resp = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`,
        {
          method: "POST",
          headers: {
            Authorization: `Basic ${authHeader}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: body.toString(),
        }
      );
      if (!resp.ok) {
        const errText = await resp.text();
        throw new Error(`Twilio SMS failed: ${errText}`);
      }
    } else if (fast2smsKey) {
      const resp = await fetch("https://www.fast2sms.com/dev/bulkV2", {
        method: "POST",
        headers: {
          authorization: fast2smsKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          route: "otp",
          variables_values: otpCode,
          numbers: localTen,
        }),
      });
      if (!resp.ok) {
        const errText = await resp.text();
        throw new Error(`Fast2SMS failed: ${errText}`);
      }
    }

    await recordAuditEvent({
      action: "PASSWORD_RESET_OTP_SENT",
      user: normalizedPhone,
      details: "Password reset OTP dispatched via SMS gateway.",
    });

    return { success: true, phone: normalizedPhone, expiresInSeconds: 300 };
  } catch (err: any) {
    serverOtpStore.delete(normalizedPhone);
    throw new AppError(502, "SMS_DELIVERY_FAILED", err?.message || "Failed to send SMS OTP.");
  }
}

export function verifySmsOtp(rawPhone: string, rawOtp: string): { verified: boolean; phone: string } {
  const digits = String(rawPhone || "").replace(/\D/g, "");
  const localTen = digits.length >= 10 ? digits.slice(-10) : "";
  const normalizedPhone = normalizeIndianPhone(localTen);
  const otp = String(rawOtp || "").trim();

  if (localTen.length !== 10 || !/^\d{6}$/.test(otp)) {
    throw new AppError(400, "INVALID_OTP_INPUT", "Valid phone number and 6-digit OTP are required.");
  }

  const record = serverOtpStore.get(normalizedPhone);
  if (!record) {
    throw new AppError(400, "OTP_NOT_FOUND", "No active OTP request found. Please request a new OTP.");
  }
  if (Date.now() > record.expiresAt) {
    serverOtpStore.delete(normalizedPhone);
    throw new AppError(400, "OTP_EXPIRED", "OTP has expired. Please request a new OTP.");
  }
  if (record.attempts >= 5) {
    serverOtpStore.delete(normalizedPhone);
    throw new AppError(429, "OTP_MAX_ATTEMPTS", "Too many incorrect OTP attempts. Please request a new OTP.");
  }
  if (record.code !== otp) {
    record.attempts += 1;
    throw new AppError(400, "OTP_INVALID", "Invalid OTP. Please check the code and try again.");
  }

  serverOtpStore.delete(normalizedPhone);
  return { verified: true, phone: normalizedPhone };
}
