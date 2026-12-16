import { createHmac, randomBytes } from "node:crypto";
import type { UserRole } from "../../server/authz";

export const STAFF_IDLE_MS = 30 * 60 * 1000;
export const STAFF_SESSION_MS = 12 * 60 * 60 * 1000;
export const CITIZEN_SESSION_MS = 30 * 24 * 60 * 60 * 1000;

export function generateSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashSessionToken(token: string, secret: string): string {
  return createHmac("sha256", secret).update(`gramsetu:session:${token}`).digest("hex");
}

export function sessionExpiry(role: UserRole, now = new Date()): Date {
  return new Date(now.getTime() + (role === "citizen" ? CITIZEN_SESSION_MS : STAFF_SESSION_MS));
}

export function isSessionExpired(role: UserRole, expiresAt: Date, lastSeenAt: Date, now = new Date()): boolean {
  if (expiresAt.getTime() <= now.getTime()) return true;
  return role !== "citizen" && now.getTime() - lastSeenAt.getTime() > STAFF_IDLE_MS;
}

export function sessionCookieName(isProduction: boolean): string {
  return isProduction ? "__Host-gramsetu_session" : "gramsetu_session";
}

export function sessionCookie(token: string, expiresAt: Date, isProduction: boolean): string {
  const parts = [
    `${sessionCookieName(isProduction)}=${token}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Expires=${expiresAt.toUTCString()}`,
  ];
  if (isProduction) parts.push("Secure");
  return parts.join("; ");
}

export function clearSessionCookie(isProduction: boolean): string {
  const parts = [`${sessionCookieName(isProduction)}=`, "Path=/", "HttpOnly", "SameSite=Lax", "Max-Age=0"];
  if (isProduction) parts.push("Secure");
  return parts.join("; ");
}

export function readSessionToken(cookieHeader: string | null, isProduction: boolean): string | null {
  if (!cookieHeader) return null;
  const name = sessionCookieName(isProduction);
  for (const part of cookieHeader.split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name && value.length > 0) return value.join("=");
  }
  return null;
}
