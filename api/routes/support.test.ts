import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthUser } from "../../server/authz";
import { HttpError } from "./http";

const mocks = vi.hoisted(() => ({
  requireUser: vi.fn(),
  create: vi.fn(),
  list: vi.fn(),
  resolve: vi.fn(),
}));

vi.mock("./http", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./http")>();
  return { ...actual, requireUser: mocks.requireUser };
});

vi.mock("../support/service", () => ({
  createSupportTicket: mocks.create,
  listSupportTickets: mocks.list,
  resolveSupportTicket: mocks.resolve,
}));

import { supportRoutes } from "./support";

const app = new Hono().route("/api/support", supportRoutes);
const user: AuthUser = {
  id: "citizen-1",
  role: "citizen",
  status: "active",
  stateCode: "21",
  householdId: "household-1",
};
const ticket = {
  id: "9ce5282c-45a8-4f0f-a06b-36dd97f2a20a",
  category: "Field workflow",
  description: "The saved form is not visible yet.",
  page: "/support",
  status: "open" as const,
  createdAt: "2027-01-01T00:00:00.000Z",
  updatedAt: "2027-01-01T00:00:00.000Z",
  resolvedAt: null,
};

function request(path: string, init: RequestInit = {}) {
  return app.request(`http://gramsetu.test${path}`, init);
}

describe("supportRoutes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.requireUser.mockResolvedValue({ user, sessionId: "session-1" });
    mocks.list.mockResolvedValue({ items: [], nextCursor: null });
    mocks.create.mockResolvedValue({ ticket, created: true });
    mocks.resolve.mockResolvedValue({ ...ticket, status: "resolved" });
  });

  it("validates creation and returns 201 for a new persistent ticket", async () => {
    const response = await request("/api/support", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        category: " Field workflow ",
        description: "  The saved form is not visible yet.  ",
        page: "/households",
        idempotencyKey: "client-request-1",
      }),
    });
    expect(response.status).toBe(201);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(mocks.create).toHaveBeenCalledWith(user, {
      category: "Field workflow",
      description: "The saved form is not visible yet.",
      page: "/households",
      idempotencyKey: "client-request-1",
    });
    expect(await response.json()).toEqual(ticket);
  });

  it("returns 200 when an idempotency retry finds the original ticket", async () => {
    mocks.create.mockResolvedValue({ ticket, created: false });
    const response = await request("/api/support", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        category: ticket.category,
        description: ticket.description,
        page: ticket.page,
        idempotencyKey: "client-request-1",
      }),
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(ticket);
  });

  it("rejects invalid or unknown creation fields before calling the service", async () => {
    const response = await request("/api/support", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ category: "Help", description: "Too short", idempotencyKey: "key", extra: true }),
    });
    expect(response.status).toBe(400);
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("validates pagination and returns the list envelope", async () => {
    const response = await request("/api/support?limit=5&cursor=cursor-1");
    expect(response.status).toBe(200);
    expect(mocks.list).toHaveBeenCalledWith(user, { limit: 5, cursor: "cursor-1" });
    expect(await response.json()).toEqual({ items: [], nextCursor: null });

    const invalid = await request("/api/support?limit=51");
    expect(invalid.status).toBe(400);
  });

  it("validates ticket ids and forwards resolution", async () => {
    const response = await request(`/api/support/${ticket.id}/resolve`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    expect(response.status).toBe(200);
    expect(mocks.resolve).toHaveBeenCalledWith(user, ticket.id);

    const invalid = await request("/api/support/not-a-uuid/resolve", { method: "POST", body: "{}" });
    expect(invalid.status).toBe(400);
    expect(mocks.resolve).toHaveBeenCalledTimes(1);
  });

  it("preserves authentication failures", async () => {
    mocks.requireUser.mockRejectedValue(new HttpError(401, "AUTH_REQUIRED"));
    const response = await request("/api/support");
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "AUTH_REQUIRED" });
    expect(mocks.list).not.toHaveBeenCalled();
  });
});
