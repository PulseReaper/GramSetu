import { randomUUID } from "node:crypto";
import { and, count, eq } from "drizzle-orm";
import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { getDb } from "../../api/queries/connection";
import { authRoutes } from "../../api/routes/auth";
import { supportRoutes } from "../../api/routes/support";
import { DEMO_ACCOUNT_EMAILS, DEMO_PASSWORD } from "../../db/seed-auth";
import { auditLogs, outbox, supportTickets } from "../../db/schema";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- Each assertion documents the API payload being exercised.
type Json = Record<string, any>;
const app = new Hono().route("/api/auth", authRoutes).route("/api/support", supportRoutes);
let requestNumber = 0;

function ip() {
  requestNumber += 1;
  return `198.51.100.${(requestNumber % 240) + 1}`;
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

function ticketInput(suffix: string) {
  return {
    category: "Field workflow",
    description: `Persistent support integration request ${suffix}.`,
    page: "/support",
    idempotencyKey: `support-integration-${suffix}`,
  };
}

describe.sequential("persistent support tickets", () => {
  it("creates ticket, outbox, and audit once and protects idempotency keys", async () => {
    expect((await api("/api/support")).status).toBe(401);
    const citizen = await login("citizen@gramsetu.example");
    const input = ticketInput(randomUUID());
    const firstResponse = await api("/api/support", { method: "POST", cookie: citizen, body: input });
    expect(firstResponse.status).toBe(201);
    const first = await json(firstResponse);
    expect(first.status).toBe("open");
    expect(first.requester).toBeUndefined();

    const retry = await api("/api/support", { method: "POST", cookie: citizen, body: input });
    expect(retry.status).toBe(200);
    expect((await json(retry)).id).toBe(first.id);
    expect((await api("/api/support", {
      method: "POST",
      cookie: citizen,
      body: { ...input, description: `${input.description} Changed.` },
    })).status).toBe(409);

    const otherUser = await login("block@gramsetu.example");
    expect((await api("/api/support", { method: "POST", cookie: otherUser, body: input })).status).toBe(409);
    const db = getDb();
    const tickets = await db.select().from(supportTickets).where(eq(supportTickets.idempotencyKey, input.idempotencyKey));
    expect(tickets).toHaveLength(1);
    const [events] = await db.select({ value: count() }).from(outbox).where(and(
      eq(outbox.eventType, "SupportTicketCreated"),
      eq(outbox.aggregateId, first.id),
    ));
    const [audits] = await db.select({ value: count() }).from(auditLogs).where(and(
      eq(auditLogs.action, "support_ticket.create"),
      eq(auditLogs.resourceId, first.id),
    ));
    expect(events.value).toBe(1);
    expect(audits.value).toBe(1);
  });

  it("lets every role create and read its own tickets without exposing requester contact details", async () => {
    for (const email of DEMO_ACCOUNT_EMAILS) {
      const cookie = await login(email);
      const input = ticketInput(randomUUID());
      const createdResponse = await api("/api/support", { method: "POST", cookie, body: input });
      expect(createdResponse.status).toBe(201);
      const created = await json(createdResponse);
      const list = await json(await api("/api/support?limit=50", { cookie }));
      expect(list.items.some((item: Json) => item.id === created.id)).toBe(true);
      const supportStaff = email === "super.admin@gramsetu.example" || email === "district@gramsetu.example";
      if (supportStaff) expect(created.requester.email).toBe(email);
      else {
        expect(created.requester).toBeUndefined();
        expect(list.items.find((item: Json) => item.id === created.id).requester).toBeUndefined();
      }
    }
  });

  it("enforces officer scope on resolution and returns requester details only to support staff", async () => {
    const citizen = await login("citizen@gramsetu.example");
    const input = ticketInput(randomUUID());
    const created = await json(await api("/api/support", { method: "POST", cookie: citizen, body: input }));
    const block = await login("block@gramsetu.example");
    expect((await api(`/api/support/${created.id}/resolve`, { method: "POST", cookie: block, body: {} })).status).toBe(403);

    const db = getDb();
    const [ticket] = await db.select().from(supportTickets).where(eq(supportTickets.id, created.id));
    await db.update(supportTickets).set({ districtCode: "354" }).where(eq(supportTickets.id, created.id));
    const district = await login("district@gramsetu.example");
    expect((await api(`/api/support/${created.id}/resolve`, { method: "POST", cookie: district, body: {} })).status).toBe(403);
    await db.update(supportTickets).set({ districtCode: ticket.districtCode }).where(eq(supportTickets.id, created.id));

    const staffList = await json(await api("/api/support?limit=50", { cookie: district }));
    const staffItem = staffList.items.find((item: Json) => item.id === created.id);
    expect(staffItem.requester.name).toBeTruthy();
    expect(staffItem.requester.email).toBe("citizen@gramsetu.example");
    const resolvedResponse = await api(`/api/support/${created.id}/resolve`, { method: "POST", cookie: district, body: {} });
    expect(resolvedResponse.status).toBe(200);
    const resolved = await json(resolvedResponse);
    expect(resolved.status).toBe("resolved");
    expect(resolved.resolvedAt).toBeTruthy();
    expect((await api(`/api/support/${created.id}/resolve`, { method: "POST", cookie: district, body: {} })).status).toBe(200);
    const [audits] = await db.select({ value: count() }).from(auditLogs).where(and(
      eq(auditLogs.action, "support_ticket.resolve"),
      eq(auditLogs.resourceId, created.id),
    ));
    expect(audits.value).toBe(1);
  });

  it("paginates without repeating tickets", async () => {
    const citizen = await login("citizen@gramsetu.example");
    for (let index = 0; index < 3; index += 1) {
      const response = await api("/api/support", {
        method: "POST",
        cookie: citizen,
        body: ticketInput(randomUUID()),
      });
      expect(response.status).toBe(201);
    }
    const first = await json(await api("/api/support?limit=2", { cookie: citizen }));
    expect(first.items).toHaveLength(2);
    expect(first.nextCursor).toBeTruthy();
    const second = await json(await api(`/api/support?limit=2&cursor=${encodeURIComponent(first.nextCursor)}`, { cookie: citizen }));
    expect(second.items.length).toBeGreaterThan(0);
    const firstIds = new Set(first.items.map((item: Json) => item.id));
    expect(second.items.every((item: Json) => !firstIds.has(item.id))).toBe(true);
  });
});
