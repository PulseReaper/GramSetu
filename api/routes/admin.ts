import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { resetDemoData } from "../auth/demo-reset";
import { assertAccess, handle, jsonInput, requireUser } from "./http";

const resetSchema = z.object({ confirmation: z.literal("RESET_DEMO") }).strict();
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
