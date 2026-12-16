import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

export const OTP_TTL_MS = 10 * 60 * 1000;
export const OTP_RESEND_MS = 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;
export const DEMO_PHONE_OTP = "246810";

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function normalizePhone(value: string): string {
  const digits = value.replace(/\D/g, "");
  return digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits;
}

export function generateOtpCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

export function hashOtp(identifier: string, code: string, secret: string): string {
  return createHmac("sha256", secret).update(`gramsetu:otp:${identifier}:${code}`).digest("hex");
}

export function verifyOtp(identifier: string, code: string, secret: string, expectedHash: string): boolean {
  const actual = Buffer.from(hashOtp(identifier, code, secret), "hex");
  const expected = Buffer.from(expectedHash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function isDemoPhone(phone: string): boolean {
  if (!/^\d{10}$/.test(phone)) return false;
  const numeric = Number(phone);
  return numeric >= 9_000_000_001 && numeric <= 9_000_000_099;
}

export function isDemoPhoneOtp(phone: string, code: string, demoMode: boolean): boolean {
  return demoMode && isDemoPhone(phone) && code === DEMO_PHONE_OTP;
}
