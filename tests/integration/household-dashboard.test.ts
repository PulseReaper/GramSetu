import { and, count, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import app from "../../api/boot";
import { getDb } from "../../api/queries/connection";
import { DEMO_PASSWORD } from "../../db/seed-auth";
import { auditLogs, householdMembers, households, householdWaterSources, outbox, telemedCases, waterSources } from "../../db/schema";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Each test asserts the relevant API payload fields.
type Json = Record<string, any>;
let counter = 0;

function ip() {
  counter += 1;
  return `192.0.2.${(counter % 240) + 1}`;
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

function householdInput(waterSourceId: string) {
  return {
    headName: "Integration Household Head",
    phone: "9876543210",
    preferredLanguage: "or",
    villageCode: "408863",
    waterSourceId,
    dateOfBirth: "1990-05-12",
    sex: "female",
    skills: ["Agriculture"],
    consentAccepted: true,
  };
}

describe.sequential("Step 3 household and dashboard APIs", () => {
  it("lists only assigned villages for ASHA and only the linked household for citizens", async () => {
    const asha = await login("asha@gramsetu.example");
    const listResponse = await api("/api/households?limit=50", { cookie: asha });
    expect(listResponse.status).toBe(200);
    const list = await json(listResponse);
    expect(list.items.length).toBeGreaterThan(0);
    expect(list.items.every((item: Json) => item.location.villageCode === "408863")).toBe(true);
    expect(list.summary.households).toBe(list.items.length);
    expect(list.summary.members).toBeGreaterThan(list.summary.households);

    const filtered = await json(await api("/api/households?villageCode=410244&limit=50", { cookie: asha }));
    expect(filtered.items).toHaveLength(0);
    const db = getDb();
    const [other] = await db.select().from(households).where(eq(households.villageCode, "410244")).limit(1);
    expect((await api(`/api/households/${other.id}`, { cookie: asha })).status).toBe(403);

    const citizen = await login("citizen@gramsetu.example");
    const citizenList = await json(await api("/api/households", { cookie: citizen }));
    expect(citizenList.items).toHaveLength(1);
    const ownId = citizenList.items[0].id;
    expect((await api(`/api/households/${ownId}`, { cookie: citizen })).status).toBe(200);
    expect((await api(`/api/households/${other.id}`, { cookie: citizen })).status).toBe(403);
    expect((await api("/api/households", { cookie: await login("district@gramsetu.example") })).status).toBe(403);
    expect((await api("/api/households", { cookie: await login("doctor@gramsetu.example") })).status).toBe(403);
  });

  it("registers a household with real LGD links, member details, audit, and outbox", async () => {
    const asha = await login("asha@gramsetu.example");
    const optionsResponse = await api("/api/households/water-options/408863", { cookie: asha });
    expect(optionsResponse.status).toBe(200);
    const options = await json(optionsResponse);
    expect(options.items.length).toBeGreaterThan(0);
    const input = householdInput(options.items[0].id);
    const createdResponse = await api("/api/households", { method: "POST", cookie: asha, body: input });
    expect(createdResponse.status).toBe(201);
    const created = await json(createdResponse);
    expect(created.household.code).toMatch(/^HH-408863-/);
    expect(created.household.code).not.toContain("DEMO");
    expect(created.household.location.districtCode).toBe("362");
    expect(created.members).toHaveLength(1);
    expect(created.members[0].age).toBeGreaterThanOrEqual(18);
    expect(created.waterSources).toHaveLength(1);
    expect(created.pendingEvents).toBe(0);
    expect(created.events.some((event: Json) => event.type === "HouseholdRegistered" && event.outboxStatus === "processed")).toBe(true);

    const db = getDb();
    const householdId = created.household.id;
    const [member] = await db.select().from(householdMembers).where(eq(householdMembers.householdId, householdId));
    expect(member.fullName).toBe(input.headName);
    const links = await db.select().from(householdWaterSources).where(eq(householdWaterSources.householdId, householdId));
    expect(links).toHaveLength(1);
    const events = await db.select().from(outbox).where(eq(outbox.householdId, householdId));
    expect(events).toHaveLength(1);
    expect(events[0].eventType).toBe("HouseholdRegistered");
    const audits = await db.select().from(auditLogs).where(and(eq(auditLogs.action, "household.create"), eq(auditLogs.resourceId, householdId)));
    expect(audits).toHaveLength(1);

    expect((await api("/api/households", { method: "POST", cookie: asha, body: { ...input, consentAccepted: false } })).status).toBe(400);
    expect((await api("/api/households", { method: "POST", cookie: await login("citizen@gramsetu.example"), body: input })).status).toBe(403);
  });

  it("rejects water links from another village", async () => {
    const db = getDb();
    const [otherSource] = await db.select().from(waterSources).where(eq(waterSources.villageCode, "410244")).limit(1);
    expect(otherSource).toBeTruthy();
    const asha = await login("asha@gramsetu.example");
    const response = await api("/api/households", {
      method: "POST",
      cookie: asha,
      body: householdInput(otherSource.id),
    });
    expect(response.status).toBe(400);
    expect((await json(response)).error).toBe("INVALID_WATER_SOURCE_LINK");
  });

  it("computes role-rooted dashboard totals and real location children", async () => {
    const stateResponse = await api("/api/dashboard?limit=50", { cookie: await login("super.admin@gramsetu.example") });
    expect(stateResponse.status).toBe(200);
    const state = await json(stateResponse);
    expect(state.scope).toMatchObject({ level: "state", code: "21" });
    expect(state.children).toHaveLength(30);
    expect(state.source).toBe("live_database_query");
    const db = getDb();
    const [total] = await db.select({ value: count() }).from(households);
    expect(state.metrics.households).toBe(total.value);
    expect(state.children.some((child: Json) => child.metrics.households === 0)).toBe(true);

    const districtCookie = await login("district@gramsetu.example");
    const district = await json(await api("/api/dashboard", { cookie: districtCookie }));
    expect(district.scope).toMatchObject({ level: "district", code: "362" });
    expect(district.children.some((child: Json) => child.code === "3463")).toBe(true);
    expect((await api("/api/dashboard?level=state&code=21", { cookie: districtCookie })).status).toBe(403);
    expect((await api("/api/dashboard?level=district&code=354", { cookie: districtCookie })).status).toBe(403);

    const block = await json(await api("/api/dashboard", { cookie: await login("block@gramsetu.example") }));
    expect(block.scope).toMatchObject({ level: "block", code: "3463" });
    const panchayat = await json(await api("/api/dashboard", { cookie: await login("panchayat@gramsetu.example") }));
    expect(panchayat.scope).toMatchObject({ level: "gp", code: "119652" });
    const asha = await json(await api("/api/dashboard", { cookie: await login("asha@gramsetu.example") }));
    expect(asha.scope.level).toBe("assigned");
    expect(asha.children).toHaveLength(1);
    expect(asha.children[0].code).toBe("408863");
    expect((await api("/api/dashboard", { cookie: await login("citizen@gramsetu.example") })).status).toBe(403);
  });

  it("returns doctor, teacher, facility, and school scoped data without household access", async () => {
    const doctor = await json(await api("/api/dashboard", { cookie: await login("doctor@gramsetu.example") }));
    expect(doctor.scope.level).toBe("facility");
    const [doctorCaseTotal] = await getDb().select({ value: count() }).from(telemedCases).where(eq(telemedCases.facilityId, doctor.scope.code));
    expect(doctor.metrics.telemedCases).toBe(doctorCaseTotal.value);
    const teacher = await json(await api("/api/dashboard", { cookie: await login("teacher@gramsetu.example") }));
    expect(teacher.scope.level).toBe("school");
    expect(teacher.metrics.students).toBe(0);
    const facilities = await json(await api("/api/options/facilities?districtCode=362"));
    expect(facilities.items.length).toBeGreaterThan(0);
    const schools = await json(await api("/api/options/schools?districtCode=362"));
    expect(schools.items.length).toBeGreaterThan(0);
  });
});
