import { randomUUID } from "node:crypto";
import { and, count, eq, inArray } from "drizzle-orm";
import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { getDb } from "../../api/queries/connection";
import { authRoutes } from "../../api/routes/auth";
import { telemedicineRoutes } from "../../api/routes/telemedicine";
import { DEMO_PASSWORD } from "../../db/seed-auth";
import {
  auditLogs,
  householdMembers,
  households,
  householdTimeline,
  outbox,
  telemedCases,
  telemedMessages,
} from "../../db/schema";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Assertions document the API payload being exercised.
type Json = Record<string, any>;
const app = new Hono().route("/api/auth", authRoutes).route("/api/telemedicine", telemedicineRoutes);
let requestNumber = 0;

function ip() {
  requestNumber += 1;
  return `198.18.0.${(requestNumber % 240) + 1}`;
}

async function api(path: string, options: { method?: "GET" | "POST"; cookie?: string; body?: unknown } = {}) {
  const headers = new Headers({ "x-forwarded-for": ip() });
  if (options.cookie) headers.set("cookie", options.cookie);
  if (options.body !== undefined) headers.set("content-type", "application/json");
  return app.fetch(new Request(`http://gramsetu.test${path}`, {
    method: options.method ?? "GET",
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  }));
}

async function login(email: string): Promise<string> {
  const response = await api("/api/auth/password-login", {
    method: "POST",
    body: { email, password: DEMO_PASSWORD },
  });
  expect(response.status).toBe(200);
  return response.headers.get("set-cookie")!.split(";")[0];
}

async function json(response: Response): Promise<Json> {
  return response.json() as Promise<Json>;
}

describe.sequential("persistent telemedicine cases", () => {
  it("enforces scope and persists packet, reply, idempotency, audit, and timeline events", async () => {
    expect((await api("/api/telemedicine")).status).toBe(401);
    const asha = await login("asha@gramsetu.example");
    const doctor = await login("doctor@gramsetu.example");
    const citizen = await login("citizen@gramsetu.example");
    expect((await api("/api/telemedicine", { cookie: citizen })).status).toBe(403);

    const db = getDb();
    const [household] = await db.select().from(households).where(eq(households.villageCode, "408863")).limit(1);
    const [member] = await db.select().from(householdMembers).where(eq(householdMembers.householdId, household.id)).limit(1);
    const [otherHousehold] = await db.select().from(households).where(eq(households.villageCode, "410244")).limit(1);
    const [otherMember] = await db.select().from(householdMembers).where(eq(householdMembers.householdId, otherHousehold.id)).limit(1);
    const input = {
      householdId: household.id,
      memberId: member.id,
      chiefComplaint: `Persistent integration fever ${randomUUID()}`,
      vitals: "Temp 99.8F · BP 118/76 · SpO2 98%",
      callbackRequested: true,
      idempotencyKey: randomUUID(),
    };

    expect((await api("/api/telemedicine", {
      method: "POST",
      cookie: asha,
      body: { ...input, householdId: otherHousehold.id, memberId: otherMember.id },
    })).status).toBe(403);
    expect((await api("/api/telemedicine", { method: "POST", cookie: doctor, body: input })).status).toBe(403);

    const createdResponse = await api("/api/telemedicine", { method: "POST", cookie: asha, body: input });
    expect(createdResponse.status).toBe(201);
    expect(createdResponse.headers.get("cache-control")).toBe("private, no-store");
    const created = await json(createdResponse);
    expect(created).toMatchObject({
      householdId: household.id,
      memberId: member.id,
      patientName: member.fullName,
      chiefComplaint: input.chiefComplaint,
      vitals: input.vitals,
      callbackRequested: true,
      status: "awaiting_doctor",
      messages: [],
    });

    const retry = await api("/api/telemedicine", { method: "POST", cookie: asha, body: input });
    expect(retry.status).toBe(200);
    expect((await json(retry)).id).toBe(created.id);
    expect((await api("/api/telemedicine", {
      method: "POST",
      cookie: asha,
      body: { ...input, chiefComplaint: `${input.chiefComplaint} changed` },
    })).status).toBe(409);

    const ashaList = await json(await api("/api/telemedicine?limit=50", { cookie: asha }));
    const doctorList = await json(await api("/api/telemedicine?limit=50", { cookie: doctor }));
    expect(ashaList.items.some((item: Json) => item.id === created.id)).toBe(true);
    expect(doctorList.items.some((item: Json) => item.id === created.id)).toBe(true);

    const replyInput = {
      body: "Rest, fluids and paracetamol as appropriate. Return for review if fever persists beyond 48 hours.",
      idempotencyKey: randomUUID(),
    };
    expect((await api(`/api/telemedicine/${created.id}/replies`, { method: "POST", cookie: asha, body: replyInput })).status).toBe(403);
    const replyResponse = await api(`/api/telemedicine/${created.id}/replies`, { method: "POST", cookie: doctor, body: replyInput });
    expect(replyResponse.status).toBe(201);
    const replied = await json(replyResponse);
    expect(replied.status).toBe("advice_received");
    expect(replied.messages).toHaveLength(1);
    expect(replied.messages[0].body).toBe(replyInput.body);
    expect(replied.messages[0].senderName).toBe("Demo PHC Doctor");

    const replyRetry = await api(`/api/telemedicine/${created.id}/replies`, { method: "POST", cookie: doctor, body: replyInput });
    expect(replyRetry.status).toBe(200);
    expect((await json(replyRetry)).messages).toHaveLength(1);
    expect((await api(`/api/telemedicine/${created.id}/replies`, {
      method: "POST",
      cookie: doctor,
      body: { ...replyInput, body: `${replyInput.body} Changed.` },
    })).status).toBe(409);
    expect((await api(`/api/telemedicine/${created.id}/replies`, {
      method: "POST",
      cookie: doctor,
      body: { ...replyInput, idempotencyKey: randomUUID() },
    })).status).toBe(409);
    expect((await api(`/api/telemedicine/${created.id}/replies`, {
      method: "POST",
      cookie: await login("super.admin@gramsetu.example"),
      body: { ...replyInput, idempotencyKey: randomUUID() },
    })).status).toBe(403);

    const storedCases = await db.select().from(telemedCases).where(eq(telemedCases.idempotencyKey, input.idempotencyKey));
    const messages = await db.select().from(telemedMessages).where(eq(telemedMessages.caseId, created.id));
    const events = await db.select().from(outbox).where(and(
      eq(outbox.aggregateType, "telemed_case"),
      eq(outbox.aggregateId, created.id),
      inArray(outbox.eventType, ["TelemedicinePacketSent", "TelemedicineAdviceReceived"]),
    ));
    const timeline = await db.select().from(householdTimeline).where(and(
      eq(householdTimeline.householdId, household.id),
      inArray(householdTimeline.eventType, ["TelemedicinePacketSent", "TelemedicineAdviceReceived"]),
    ));
    const [createAudits] = await db.select({ value: count() }).from(auditLogs).where(and(
      eq(auditLogs.action, "telemed.create"),
      eq(auditLogs.resourceId, created.id),
    ));
    const [replyAudits] = await db.select({ value: count() }).from(auditLogs).where(and(
      eq(auditLogs.action, "telemed.reply"),
      eq(auditLogs.resourceId, created.id),
    ));
    expect(storedCases).toHaveLength(1);
    expect(messages).toHaveLength(1);
    expect(events.map((event) => event.eventType).sort()).toEqual(["TelemedicineAdviceReceived", "TelemedicinePacketSent"]);
    expect(events.every((event) => event.status === "processed")).toBe(true);
    expect(timeline.map((entry) => entry.eventType).sort()).toEqual(["TelemedicineAdviceReceived", "TelemedicinePacketSent"]);
    expect(createAudits.value).toBe(1);
    expect(replyAudits.value).toBe(1);

    const returnedToAsha = await json(await api("/api/telemedicine?limit=50", { cookie: asha }));
    const returnedCase = returnedToAsha.items.find((item: Json) => item.id === created.id);
    expect(returnedCase.status).toBe("advice_received");
    expect(returnedCase.messages).toHaveLength(1);
  });

  it("validates request bodies, case ids, and pagination before writes", async () => {
    const asha = await login("asha@gramsetu.example");
    expect((await api("/api/telemedicine?limit=51", { cookie: asha })).status).toBe(400);
    expect((await api("/api/telemedicine?cursor=invalid", { cookie: asha })).status).toBe(400);
    expect((await api("/api/telemedicine", {
      method: "POST",
      cookie: asha,
      body: { chiefComplaint: "short", idempotencyKey: "short" },
    })).status).toBe(400);
    expect((await api("/api/telemedicine/not-a-uuid/replies", {
      method: "POST",
      cookie: await login("doctor@gramsetu.example"),
      body: { body: "Valid advice", idempotencyKey: randomUUID() },
    })).status).toBe(400);
  });
});
