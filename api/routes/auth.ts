import { inArray } from "drizzle-orm";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { users } from "@db/schema";
import { DEMO_ACCOUNT_EMAILS, DEMO_PASSWORD } from "@db/seed-auth";
import { scopeFilter } from "../../server/authz";
import { passwordLogin, signUp } from "../auth/account-service";
import { demoModeEnabled } from "../auth/config";
import { normalizeIdentifier } from "../auth/identifiers";
import { normalizePhone } from "../auth/otp";
import { defaultOtpProviders, requestOtp, verifyOtpChallenge, type OtpProviders } from "../auth/otp-service";
import { authenticateRequest, destroySession, expiredSessionCookie } from "../auth/session-service";
import { getDb } from "../queries/connection";
import { handle, HttpError, jsonInput, requireUser } from "./http";

const jsonLimit = bodyLimit({ maxSize: 32 * 1024, onError: (c) => c.json({ error: "PAYLOAD_TOO_LARGE" }, 413) });
const code = z.string().regex(/^\d{1,12}$/);
const id = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
const contact = {
  channel: z.enum(["email", "phone"]),
  identifier: z.string().trim().min(3).max(320),
};

function validateContact(data: { channel: "email" | "phone"; identifier: string }, ctx: z.RefinementCtx): void {
  const identifier = normalizeIdentifier(data.channel, data.identifier);
  const valid = data.channel === "email"
    ? z.string().email().max(320).safeParse(identifier).success
    : /^[6-9]\d{9}$/.test(normalizePhone(identifier));
  if (!valid) ctx.addIssue({ code: "custom", path: ["identifier"], message: `Invalid ${data.channel} identifier` });
}

const signUpSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  ...contact,
  password: z.string().min(10).max(128).optional(),
  role: z.enum(["district_officer", "block_officer", "panchayat_officer", "doctor", "asha", "teacher", "citizen"]),
  districtCode: code.optional(),
  blockCode: code.optional(),
  gpCode: code.optional(),
  villageCode: code.optional(),
  householdId: id.optional(),
  facilityId: id.optional(),
  schoolId: id.optional(),
  reason: z.string().trim().max(2000).optional(),
  consentAccepted: z.literal(true),
}).strict().superRefine(validateContact);

const otpRequestSchema = z.object({
  ...contact,
  purpose: z.enum(["login", "sign_up"]),
}).strict().superRefine(validateContact);

const otpVerifySchema = z.object({
  challengeId: id,
  code: z.string().regex(/^\d{6}$/),
}).strict();

const passwordLoginSchema = z.object({
  email: z.string().trim().email().max(320),
  password: z.string().min(1).max(128),
}).strict();

export function createAuthRoutes(providers: OtpProviders = defaultOtpProviders): Hono {
  const routes = new Hono();
  routes.use("*", async (c, next) => {
    c.header("Cache-Control", "no-store");
    await next();
  });

  routes.post("/sign-up", jsonLimit, (c) => handle(c, async () => {
    const input = await jsonInput(c, signUpSchema);
    const result = await signUp(input, c.req.raw);
    return c.json({
      ...result,
      next: input.role === "citizen" ? "verify_contact_to_activate" : "verify_contact_then_wait_for_approval",
    }, 201);
  }));

  routes.post("/otp/request", jsonLimit, (c) => handle(c, async () => {
    const input = await jsonInput(c, otpRequestSchema);
    const result = await requestOtp({ ...input, req: c.req.raw, providers });
    return c.json({
      ...result,
      ...(result.delivery === "demo_not_sent" ? { notice: "Demo mode: no SMS sent" } : {}),
    }, 201);
  }));

  routes.post("/otp/verify", jsonLimit, (c) => handle(c, async () => {
    const input = await jsonInput(c, otpVerifySchema);
    const result = await verifyOtpChallenge({ ...input, req: c.req.raw });
    if (result.cookie) c.header("Set-Cookie", result.cookie);
    return c.json({
      user: result.user,
      expiresAt: result.expiresAt,
      staffApprovalRequired: result.staffApprovalRequired,
    });
  }));

  routes.post("/password-login", jsonLimit, (c) => handle(c, async () => {
    const input = await jsonInput(c, passwordLoginSchema);
    const result = await passwordLogin({ ...input, req: c.req.raw });
    c.header("Set-Cookie", result.cookie);
    return c.json({ user: result.user, expiresAt: result.expiresAt });
  }));

  routes.post("/logout", jsonLimit, (c) => handle(c, async () => {
    const auth = await authenticateRequest(c.req.raw);
    const cookie = auth ? await destroySession(auth, c.req.raw) : expiredSessionCookie();
    c.header("Set-Cookie", cookie);
    return c.json({ loggedOut: true });
  }));

  routes.get("/me", (c) => handle(c, async () => {
    const auth = await requireUser(c);
    return c.json({ user: auth.user, scope: scopeFilter(auth.user), sessionId: auth.sessionId });
  }));

  routes.get("/demo-accounts", (c) => handle(c, async () => {
    if (!demoModeEnabled()) throw new HttpError(404, "NOT_FOUND");
    const rows = await getDb().select({
      id: users.id,
      fullName: users.fullName,
      email: users.email,
      role: users.role,
      status: users.status,
      stateCode: users.stateCode,
      districtCode: users.districtCode,
      blockCode: users.blockCode,
      gpCode: users.gpCode,
      villageCode: users.villageCode,
    }).from(users).where(inArray(users.email, [...DEMO_ACCOUNT_EMAILS]));
    if (rows.length !== DEMO_ACCOUNT_EMAILS.length) throw new HttpError(503, "DEMO_ACCOUNTS_NOT_READY");
    return c.json({
      demoMode: true,
      password: DEMO_PASSWORD,
      accounts: DEMO_ACCOUNT_EMAILS.map((email) => rows.find((row) => row.email === email)!),
    });
  }));

  return routes;
}

export const authRoutes = createAuthRoutes();
