import { randomUUID } from "node:crypto";
import { and, eq, isNotNull, ne } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import app from "../../api/boot";
import { defaultOtpProviders } from "../../api/auth/otp-service";
import { getDb } from "../../api/queries/connection";
import { DEMO_PASSWORD } from "../../db/seed-auth";
import { auditLogs, authRateLimits, households, otpChallenges, sessions, users, userVillageAssignments } from "../../db/schema";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Each test asserts the shape of its dynamic JSON payload.
type Json = Record<string, any>;
let requestCounter = 0;
const sentCodes = new Map<string, string>();

function testIp(): string {
  requestCounter += 1;
  return `198.51.100.${(requestCounter % 240) + 1}`;
}

async function api(path: string, options: {
  method?: "GET" | "POST";
  body?: unknown;
  cookie?: string;
  ip?: string;
} = {}): Promise<Response> {
  const headers = new Headers({ "x-forwarded-for": options.ip ?? testIp() });
  if (options.body !== undefined) headers.set("content-type", "application/json");
  if (options.cookie) headers.set("cookie", options.cookie);
  return app.fetch(new Request(`http://gramsetu.test${path}`, {
    method: options.method ?? "GET",
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  }));
}

async function body(response: Response): Promise<Json> {
  return await response.json() as Json;
}

function cookie(response: Response): string {
  const value = response.headers.get("set-cookie");
  expect(value).toBeTruthy();
  expect(value).toContain("HttpOnly");
  expect(value).toContain("SameSite=Lax");
  return value!.split(";")[0];
}

async function login(email: string, password = DEMO_PASSWORD) {
  const response = await api("/api/auth/password-login", {
    method: "POST",
    body: { email, password },
  });
  const payload = await body(response);
  return { response, payload, cookie: response.status === 200 ? cookie(response) : null };
}

function signUpPayload(email: string, role = "citizen", villageCode = "408863"): Json {
  return {
    fullName: `Integration ${role} ${email.slice(0, 8)}`,
    channel: "email",
    identifier: email,
    password: "Integration2027!",
    role,
    villageCode,
    consentAccepted: true,
  };
}

async function requestEmailOtp(email: string, purpose: "login" | "sign_up"): Promise<Response> {
  return api("/api/auth/otp/request", {
    method: "POST",
    body: { channel: "email", identifier: email, purpose },
  });
}

async function verifyEmailSignUp(email: string): Promise<Response> {
  const requested = await requestEmailOtp(email, "sign_up");
  expect(requested.status).toBe(201);
  const challenge = await body(requested);
  const verified = await api("/api/auth/otp/verify", {
    method: "POST",
    body: { challengeId: challenge.challengeId, code: sentCodes.get(email) },
  });
  expect(verified.status).toBe(200);
  return verified;
}

beforeEach(() => {
  sentCodes.clear();
  vi.spyOn(defaultOtpProviders.email, "sendOtp").mockImplementation(async (email, code) => {
    sentCodes.set(email, code);
    return { provider: "resend", delivery: "sent", providerMessageId: `integration-${randomUUID()}` };
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  process.env.DEMO_MODE = "true";
});

describe.sequential("Step 2 API integration", () => {
  it("drills down through real LGD locations in three districts", async () => {
    const cases = [
      { district: ["362", "Khordha"], block: ["3463", "Jatni"], gp: ["119652", "Chhanghara"], village: ["408863", "Chhanaghar"] },
      { district: ["354", "Ganjam"], block: ["3375", "Jagannathprasad"], gp: ["117805", "Rudhapadar"], village: ["410244", "Badagunduri Badi"] },
      { district: ["369", "Puri"], block: ["3538", "Delanga"], gp: ["120917", "Harirajpur"], village: ["408535", "Bang"] },
    ];
    for (const item of cases) {
      const districts = await body(await api(`/api/locations/children?level=district&q=${encodeURIComponent(item.district[1])}`));
      expect(districts.items.some((row: Json) => row.code === item.district[0])).toBe(true);
      const blocks = await body(await api(`/api/locations/children?level=block&parentCode=${item.district[0]}&q=${encodeURIComponent(item.block[1])}`));
      expect(blocks.items.some((row: Json) => row.code === item.block[0])).toBe(true);
      const gps = await body(await api(`/api/locations/children?level=gp&parentCode=${item.block[0]}&q=${encodeURIComponent(item.gp[1])}`));
      expect(gps.items.some((row: Json) => row.code === item.gp[0])).toBe(true);
      const villages = await body(await api(`/api/locations/children?level=village&parentCode=${item.gp[0]}&q=${encodeURIComponent(item.village[1])}`));
      expect(villages.items.some((row: Json) => row.code === item.village[0] && row.districtCode === item.district[0])).toBe(true);
    }
    expect((await api("/api/locations/children?level=village")).status).toBe(400);
  });

  it("signs in every judge account and enforces Step 2 role limits", async () => {
    const panel = await api("/api/auth/demo-accounts");
    expect(panel.status).toBe(200);
    const accounts = (await body(panel)).accounts as Json[];
    expect(accounts).toHaveLength(8);
    for (const account of accounts) {
      const result = await login(account.email);
      expect(result.response.status).toBe(200);
      expect(result.payload.user.role).toBe(account.role);
      const me = await api("/api/auth/me", { cookie: result.cookie! });
      expect(me.status).toBe(200);
      expect((await body(me)).user.id).toBe(account.id);
      const staffList = await api("/api/staff-requests?status=pending", { cookie: result.cookie! });
      const mayReadStaff = ["super_admin", "district_officer", "block_officer"].includes(account.role);
      expect(staffList.status).toBe(mayReadStaff ? 200 : 403);
      const reset = await api("/api/admin/demo-reset", {
        method: "POST",
        cookie: result.cookie!,
        body: { confirmation: "RESET_DEMO" },
      });
      expect(reset.status).toBe(account.role === "super_admin" ? 200 : 403);
      if (account.role === "super_admin") {
        expect((await body(reset)).restored.households).toBe(60);
      }
      expect((await api("/api/auth/logout", { method: "POST", cookie: result.cookie! })).status).toBe(200);
      expect((await api("/api/auth/me", { cookie: result.cookie! })).status).toBe(401);
    }
  });

  it("rejects invalid input, unknown routes, and invalid passwords", async () => {
    expect((await api("/api/auth/me")).status).toBe(401);
    expect((await api("/api/not-registered")).status).toBe(404);
    const superAdmin = await api("/api/auth/sign-up", {
      method: "POST",
      body: { ...signUpPayload("admin-attempt@example.org"), role: "super_admin" },
    });
    expect(superAdmin.status).toBe(400);
    const noConsent = await api("/api/auth/sign-up", {
      method: "POST",
      body: { ...signUpPayload("no-consent@example.org"), consentAccepted: false },
    });
    expect(noConsent.status).toBe(400);
    const injectedHouseholdEmail = `household-injection-${randomUUID()}@example.org`;
    const injectedHousehold = await api("/api/auth/sign-up", {
      method: "POST",
      body: { ...signUpPayload(injectedHouseholdEmail), householdId: randomUUID() },
    });
    expect(injectedHousehold.status).toBe(400);
    expect(await getDb().select().from(users).where(eq(users.email, injectedHouseholdEmail)).limit(1)).toHaveLength(0);
    expect((await login("district@gramsetu.example", "incorrect-password")).response.status).toBe(401);
  });

  it("activates a citizen only after email OTP verification", async () => {
    const email = `citizen-${randomUUID()}@example.org`;
    const created = await api("/api/auth/sign-up", { method: "POST", body: signUpPayload(email) });
    expect(created.status).toBe(201);
    expect((await body(created)).status).toBe("pending");
    expect((await api("/api/auth/password-login", {
      method: "POST",
      body: { email, password: "Integration2027!" },
    })).status).toBe(403);

    const requested = await requestEmailOtp(email, "sign_up");
    expect(requested.status).toBe(201);
    const challenge = await body(requested);
    expect(challenge.delivery).toBe("sent");
    const wrong = await api("/api/auth/otp/verify", {
      method: "POST",
      body: { challengeId: challenge.challengeId, code: "000000" },
    });
    expect(wrong.status).toBe(400);
    expect((await body(wrong)).attemptsRemaining).toBe(4);

    const verified = await api("/api/auth/otp/verify", {
      method: "POST",
      body: { challengeId: challenge.challengeId, code: sentCodes.get(email) },
    });
    expect(verified.status).toBe(200);
    expect((await body(verified)).user.status).toBe("active");
    const sessionCookie = cookie(verified);
    expect((await api("/api/auth/me", { cookie: sessionCookie })).status).toBe(200);
    expect((await api("/api/auth/otp/verify", {
      method: "POST",
      body: { challengeId: challenge.challengeId, code: sentCodes.get(email) },
    })).status).toBe(400);

    const db = getDb();
    const [row] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    expect(row.status).toBe("active");
    expect(row.contactVerifiedAt).toBeTruthy();
    expect(row.consentAt).toBeTruthy();
    expect(row.consentPurpose).toContain("GramSetu account");
    expect((await api("/api/auth/sign-up", { method: "POST", body: signUpPayload(email) })).status).toBe(409);
  });

  it("keeps staff pending after OTP and activates ASHA only with scoped assignments", async () => {
    const email = `asha-${randomUUID()}@example.org`;
    const createdResponse = await api("/api/auth/sign-up", { method: "POST", body: signUpPayload(email, "asha") });
    const created = await body(createdResponse);
    expect(createdResponse.status).toBe(201);
    expect(created.staffRequestId).toBeTruthy();
    const requested = await requestEmailOtp(email, "sign_up");
    const challenge = await body(requested);
    const verified = await api("/api/auth/otp/verify", {
      method: "POST",
      body: { challengeId: challenge.challengeId, code: sentCodes.get(email) },
    });
    expect(verified.status).toBe(200);
    expect(verified.headers.get("set-cookie")).toBeNull();
    expect((await body(verified)).staffApprovalRequired).toBe(true);

    const district = await login("district@gramsetu.example");
    const rejectedAssignment = await api(`/api/staff-requests/${created.staffRequestId}/review`, {
      method: "POST",
      cookie: district.cookie!,
      body: { decision: "approved", villageCodes: ["410244"] },
    });
    expect(rejectedAssignment.status).toBe(400);
    const approved = await api(`/api/staff-requests/${created.staffRequestId}/review`, {
      method: "POST",
      cookie: district.cookie!,
      body: { decision: "approved", villageCodes: ["408863"] },
    });
    expect(approved.status).toBe(200);

    const loginOtp = await requestEmailOtp(email, "login");
    const loginChallenge = await body(loginOtp);
    const active = await api("/api/auth/otp/verify", {
      method: "POST",
      body: { challengeId: loginChallenge.challengeId, code: sentCodes.get(email) },
    });
    expect(active.status).toBe(200);
    const activeBody = await body(active);
    expect(activeBody.user.assignedVillageCodes).toEqual(["408863"]);
    const sessionCookie = cookie(active);
    const me = await body(await api("/api/auth/me", { cookie: sessionCookie }));
    expect(me.scope.kind).toBe("assigned_villages");
    expect((await api("/api/staff-requests", { cookie: sessionCookie })).status).toBe(403);
    expect((await api(`/api/staff-requests/${created.staffRequestId}/review`, {
      method: "POST",
      cookie: district.cookie!,
      body: { decision: "approved", villageCodes: ["408863"] },
    })).status).toBe(409);
  });

  it("blocks cross-district approval and filters the officer approval queue", async () => {
    const email = `ganjam-asha-${randomUUID()}@example.org`;
    const created = await body(await api("/api/auth/sign-up", {
      method: "POST",
      body: signUpPayload(email, "asha", "410244"),
    }));
    const district = await login("district@gramsetu.example");
    const response = await api(`/api/staff-requests/${created.staffRequestId}/review`, {
      method: "POST",
      cookie: district.cookie!,
      body: { decision: "approved", villageCodes: ["410244"] },
    });
    expect(response.status).toBe(403);
    const queue = await body(await api("/api/staff-requests?status=pending&limit=100", { cookie: district.cookie! }));
    expect(queue.items.some((item: Json) => item.id === created.staffRequestId)).toBe(false);
    const superAdmin = await login("super.admin@gramsetu.example");
    const stateQueue = await body(await api("/api/staff-requests?status=pending&limit=100", { cookie: superAdmin.cookie! }));
    expect(stateQueue.items.some((item: Json) => item.id === created.staffRequestId)).toBe(true);
  });

  it("requires valid facility and school mappings for doctors and teachers", async () => {
    const district = await login("district@gramsetu.example");
    const db = getDb();
    const [demoDoctor] = await db.select().from(users).where(eq(users.email, "doctor@gramsetu.example")).limit(1);
    const [demoTeacher] = await db.select().from(users).where(eq(users.email, "teacher@gramsetu.example")).limit(1);

    const doctorEmail = `doctor-${randomUUID()}@example.org`;
    const doctorRequest = await body(await api("/api/auth/sign-up", {
      method: "POST",
      body: signUpPayload(doctorEmail, "doctor"),
    }));
    const unverifiedApproval = await api(`/api/staff-requests/${doctorRequest.staffRequestId}/review`, {
      method: "POST",
      cookie: district.cookie!,
      body: { decision: "approved", facilityId: demoDoctor.facilityId },
    });
    expect(unverifiedApproval.status).toBe(409);
    expect((await body(unverifiedApproval)).error).toBe("CONTACT_VERIFICATION_REQUIRED");
    await verifyEmailSignUp(doctorEmail);
    expect((await api(`/api/staff-requests/${doctorRequest.staffRequestId}/review`, {
      method: "POST",
      cookie: district.cookie!,
      body: { decision: "approved" },
    })).status).toBe(400);
    const doctorApproval = await api(`/api/staff-requests/${doctorRequest.staffRequestId}/review`, {
      method: "POST",
      cookie: district.cookie!,
      body: { decision: "approved", facilityId: demoDoctor.facilityId },
    });
    expect(doctorApproval.status, JSON.stringify(await body(doctorApproval))).toBe(200);

    const teacherEmail = `teacher-${randomUUID()}@example.org`;
    const teacherRequest = await body(await api("/api/auth/sign-up", {
      method: "POST",
      body: signUpPayload(teacherEmail, "teacher"),
    }));
    await verifyEmailSignUp(teacherEmail);
    expect((await api(`/api/staff-requests/${teacherRequest.staffRequestId}/review`, {
      method: "POST",
      cookie: district.cookie!,
      body: { decision: "approved" },
    })).status).toBe(400);
    const teacherApproval = await api(`/api/staff-requests/${teacherRequest.staffRequestId}/review`, {
      method: "POST",
      cookie: district.cookie!,
      body: { decision: "approved", schoolId: demoTeacher.schoolId },
    });
    expect(teacherApproval.status, JSON.stringify(await body(teacherApproval))).toBe(200);
  });

  it("labels demo phone OTP, enforces resend cooldown, and locks after five attempts", async () => {
    const requested = await api("/api/auth/otp/request", {
      method: "POST",
      body: { channel: "phone", identifier: "9000000008", purpose: "login" },
    });
    expect(requested.status).toBe(201);
    const challenge = await body(requested);
    expect(challenge.delivery).toBe("demo_not_sent");
    expect(challenge.notice).toBe("Demo mode: no SMS sent");
    expect(challenge.demoCode).toBe("246810");
    const verified = await api("/api/auth/otp/verify", {
      method: "POST",
      body: { challengeId: challenge.challengeId, code: "246810" },
    });
    expect(verified.status).toBe(200);
    expect((await api("/api/auth/otp/request", {
      method: "POST",
      body: { channel: "phone", identifier: "9000000008", purpose: "login" },
    })).status).toBe(429);

    const limitedRequest = await api("/api/auth/otp/request", {
      method: "POST",
      body: { channel: "phone", identifier: "9000000006", purpose: "login" },
    });
    const limited = await body(limitedRequest);
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const wrong = await api("/api/auth/otp/verify", {
        method: "POST",
        body: { challengeId: limited.challengeId, code: "000000" },
      });
      expect(wrong.status).toBe(400);
      expect((await body(wrong)).attemptsRemaining).toBe(5 - attempt);
    }
    expect((await api("/api/auth/otp/verify", {
      method: "POST",
      body: { challengeId: limited.challengeId, code: "246810" },
    })).status).toBe(429);
  });

  it("does not accept demo OTP when demo mode is disabled", async () => {
    const requested = await api("/api/auth/otp/request", {
      method: "POST",
      body: { channel: "phone", identifier: "9000000007", purpose: "login" },
    });
    const challenge = await body(requested);
    process.env.DEMO_MODE = "false";
    expect((await api("/api/auth/demo-accounts")).status).toBe(404);
    expect((await api("/api/auth/otp/verify", {
      method: "POST",
      body: { challengeId: challenge.challengeId, code: "246810" },
    })).status).toBe(400);
    expect((await api("/api/auth/otp/request", {
      method: "POST",
      body: { channel: "phone", identifier: "9000000009", purpose: "sign_up" },
    })).status).toBe(503);
  });

  it("returns 503 instead of claiming email delivery when Resend is unconfigured", async () => {
    vi.restoreAllMocks();
    const email = `unconfigured-${randomUUID()}@example.org`;
    expect((await api("/api/auth/sign-up", { method: "POST", body: signUpPayload(email) })).status).toBe(201);
    const response = await requestEmailOtp(email, "sign_up");
    expect(response.status).toBe(503);
    expect((await body(response)).error).toBe("EMAIL_NOT_CONFIGURED");
  });

  it("expires staff sessions after inactivity and deletes the stored session", async () => {
    const result = await login("block@gramsetu.example");
    const me = await body(await api("/api/auth/me", { cookie: result.cookie! }));
    const db = getDb();
    await db.update(sessions).set({ lastSeenAt: new Date(Date.now() - 31 * 60_000) }).where(eq(sessions.id, me.sessionId));
    expect((await api("/api/auth/me", { cookie: result.cookie! })).status).toBe(401);
    const remaining = await db.select().from(sessions).where(eq(sessions.id, me.sessionId));
    expect(remaining).toHaveLength(0);
  });

  it("persists login rate limits and returns Retry-After", async () => {
    const email = `missing-${randomUUID()}@example.org`;
    const ip = "203.0.113.77";
    for (let attempt = 0; attempt < 10; attempt += 1) {
      expect((await api("/api/auth/password-login", {
        method: "POST",
        ip,
        body: { email, password: "incorrect-password" },
      })).status).toBe(401);
    }
    const limited = await api("/api/auth/password-login", {
      method: "POST",
      ip,
      body: { email, password: "incorrect-password" },
    });
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get("retry-after"))).toBeGreaterThan(0);
    const blockedBuckets = await getDb().select().from(authRateLimits).where(and(
      eq(authRateLimits.action, "auth.password_login"),
      isNotNull(authRateLimits.blockedUntil),
    ));
    expect(blockedBuckets.length).toBeGreaterThan(0);
  });

  it("expires old OTP challenges and records the request IP only as a hash", async () => {
    const email = `expiry-${randomUUID()}@example.org`;
    await api("/api/auth/sign-up", { method: "POST", body: signUpPayload(email) });
    const requested = await requestEmailOtp(email, "sign_up");
    const challenge = await body(requested);
    const db = getDb();
    await db.update(otpChallenges).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(otpChallenges.id, challenge.challengeId));
    expect((await api("/api/auth/otp/verify", {
      method: "POST",
      body: { challengeId: challenge.challengeId, code: sentCodes.get(email) },
    })).status).toBe(400);
    const [stored] = await db.select().from(otpChallenges).where(eq(otpChallenges.id, challenge.challengeId));
    expect(stored.requestIpHash).toMatch(/^[0-9a-f]{64}$/);
    expect(stored.codeHash).not.toContain(sentCodes.get(email));
  });

  it("restores seed-owned data and judge accounts without removing unrelated sign-ups", async () => {
    const db = getDb();
    const [admin] = await db.select().from(users).where(eq(users.email, "super.admin@gramsetu.example")).limit(1);
    const [asha] = await db.select().from(users).where(eq(users.email, "asha@gramsetu.example")).limit(1);
    const [citizen] = await db.select().from(users).where(eq(users.email, "citizen@gramsetu.example")).limit(1);
    await db.update(users).set({ status: "suspended" }).where(eq(users.id, asha.id));
    await db.update(households).set({ headName: "Changed during integration test" }).where(eq(households.id, citizen.householdId!));
    await db.insert(userVillageAssignments).values({
      id: randomUUID(),
      userId: asha.id,
      assignedBy: admin.id,
      stateCode: "21",
      districtCode: "354",
      blockCode: "3375",
      gpCode: "117805",
      villageCode: "410244",
    });
    const adminSession = await login("super.admin@gramsetu.example");
    const response = await api("/api/admin/demo-reset", {
      method: "POST",
      cookie: adminSession.cookie!,
      body: { confirmation: "RESET_DEMO" },
    });
    expect(response.status).toBe(200);
    expect((await body(response)).restored.households).toBe(60);
    expect((await api("/api/auth/me", { cookie: adminSession.cookie! })).status).toBe(200);
    const [restoredAsha] = await db.select().from(users).where(eq(users.id, asha.id));
    expect(restoredAsha.status).toBe("active");
    const [restoredHousehold] = await db.select().from(households).where(eq(households.id, citizen.householdId!));
    expect(restoredHousehold.headName).not.toBe("Changed during integration test");
    const assignments = await db.select().from(userVillageAssignments).where(eq(userVillageAssignments.userId, asha.id));
    expect(assignments).toHaveLength(1);
    expect(assignments[0].villageCode).toBe("408863");
    const unrelated = await db.select().from(users).where(and(eq(users.role, "citizen"), ne(users.email, "citizen@gramsetu.example")));
    expect(unrelated.length).toBeGreaterThan(0);
    const resetAudits = await db.select().from(auditLogs).where(eq(auditLogs.action, "admin.demo_reset"));
    expect(resetAudits.length).toBeGreaterThan(0);
    expect((await login("asha@gramsetu.example")).response.status).toBe(200);
  });
});
