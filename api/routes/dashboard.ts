import { Hono } from "hono";
import { z } from "zod";
import { getDashboard } from "../dashboard/service";
import { handle, queryInput, requireUser } from "./http";

const dashboardQuery = z.object({
  level: z.enum(["state", "district", "block", "gp", "village"]).optional(),
  code: z.string().regex(/^\d{1,20}$/).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.string().regex(/^\d{1,20}$/).optional(),
}).strict();

export const dashboardRoutes = new Hono();
dashboardRoutes.use("*", async (c, next) => {
  c.header("Cache-Control", "private, no-store");
  await next();
});

dashboardRoutes.get("/", (c) => handle(c, async () => {
  const { user } = await requireUser(c);
  return c.json(await getDashboard(user, queryInput(c, dashboardQuery)));
}));
