import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { listStaffRequests, reviewStaffRequest } from "../auth/staff-service";
import { handle, HttpError, jsonInput, queryInput, requireUser } from "./http";

const databaseId = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);

const listQuery = z.object({
  status: z.enum(["pending", "approved", "rejected"]).default("pending"),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: databaseId.optional(),
}).strict();

const reviewBody = z.object({
  decision: z.enum(["approved", "rejected"]),
  reviewNote: z.string().trim().max(2000).optional(),
  villageCodes: z.array(z.string().regex(/^\d{1,12}$/)).min(1).max(50).optional(),
  facilityId: databaseId.optional(),
  schoolId: databaseId.optional(),
}).strict();

const requestParams = z.object({ id: databaseId }).strict();
const jsonLimit = bodyLimit({ maxSize: 32 * 1024, onError: (c) => c.json({ error: "PAYLOAD_TOO_LARGE" }, 413) });

export const staffRequestRoutes = new Hono();
staffRequestRoutes.use("*", async (c, next) => {
  c.header("Cache-Control", "no-store");
  await next();
});

staffRequestRoutes.get("/", (c) => handle(c, async () => {
  const { user } = await requireUser(c);
  const query = queryInput(c, listQuery);
  return c.json(await listStaffRequests(user, query));
}));

staffRequestRoutes.post("/:id/review", jsonLimit, (c) => handle(c, async () => {
  const { user } = await requireUser(c);
  const params = requestParams.safeParse(c.req.param());
  if (!params.success) throw new HttpError(400, "INVALID_INPUT");
  const body = await jsonInput(c, reviewBody);
  const result = await reviewStaffRequest(user, {
    ...body,
    requestId: params.data.id,
    req: c.req.raw,
  });
  return c.json(result);
}));
