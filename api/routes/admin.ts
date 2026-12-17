import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { resetDemoData } from "../auth/demo-reset";
import { processOutboxEvents } from "../jobs/outbox-processor";
import { ensureDashboardRollupRows, refreshDashboardRollups } from "../jobs/rollup";
import { assertAccess, handle, HttpError, jsonInput, requireUser } from "./http";

const resetSchema = z.object({ confirmation: z.literal("RESET_DEMO") }).strict();
const processOutboxSchema = z.preprocess(
  (value) => value === null ? {} : value,
  z.object({ limit: z.number().int().min(1).max(100).default(25) }).strict(),
);
const refreshRollupsSchema = z.preprocess(
  (value) => value === null ? {} : value,
  z.object({
    limit: z.number().int().min(1).max(500).default(100),
    locationLevel: z.enum(["state", "district", "block", "gp", "village"]).optional(),
  }).strict(),
);
const jsonLimit = bodyLimit({ maxSize: 4 * 1024, onError: (c) => c.json({ error: "PAYLOAD_TOO_LARGE" }, 413) });

export const adminRoutes = new Hono();
adminRoutes.use("*", async (c, next) => {
  c.header("Cache-Control", "no-store");
  await next();
});

adminRoutes.post("/demo-reset", jsonLimit, (c) => handle(c, async () => {
  const auth = await requireUser(c);
  assertAccess(auth.user, "admin.reset", { kind: "admin" });
  await jsonInput(c, resetSchema);
  const restored = await resetDemoData(auth.user, auth.sessionId, c.req.raw);
  return c.json({ reset: true, restored });
}));

adminRoutes.post("/jobs/process-outbox", jsonLimit, (c) => handle(c, async () => {
  const { user } = await requireUser(c);
  if (user.role !== "super_admin") throw new HttpError(403, "NO_ACCESS");
  const input = await jsonInput(c, processOutboxSchema);
  return c.json(await processOutboxEvents(input.limit));
}));

adminRoutes.post("/jobs/refresh-rollups", jsonLimit, (c) => handle(c, async () => {
  const { user } = await requireUser(c);
  if (user.role !== "super_admin") throw new HttpError(403, "NO_ACCESS");
  const input = await jsonInput(c, refreshRollupsSchema);
  const created = await ensureDashboardRollupRows();
  const refreshed = await refreshDashboardRollups(input.limit, input.locationLevel);
  return c.json({ created, refreshed });
}));
