import { createHmac } from "node:crypto";
import { env } from "../lib/env";
import { normalizeEmail, normalizePhone } from "./otp";

export type ContactChannel = "email" | "phone";

export function authSecret(): string {
  if (env.appSecret.length < 32) throw new Error("APP_SECRET must contain at least 32 characters");
  return env.appSecret;
}

export function normalizeIdentifier(channel: ContactChannel, value: string): string {
  return channel === "email" ? normalizeEmail(value) : normalizePhone(value);
}

export function hashIdentifier(channel: ContactChannel, identifier: string): string {
  return createHmac("sha256", authSecret())
    .update(`gramsetu:identifier:${channel}:${normalizeIdentifier(channel, identifier)}`)
    .digest("hex");
}

export function hashIp(ip: string): string {
  return createHmac("sha256", authSecret()).update(`gramsetu:ip:${ip}`).digest("hex");
}

export function requestIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || req.headers.get("x-real-ip")?.trim() || "unknown";
}
