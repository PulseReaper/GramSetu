import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { createHousehold, getHouseholdDetail, listHouseholds, listWaterSourceOptions } from "../households/service";
import { handle, HttpError, jsonInput, queryInput, requireUser } from "./http";

const databaseId = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
const listQuery = z.object({
  q: z.string().trim().max(100).optional(),
  villageCode: z.string().regex(/^\d{1,12}$/).optional(),
  risk: z.enum(["pregnancy", "high_risk_pregnancy", "SAM", "MAM", "elderly"]).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  cursor: z.string().max(1000).optional(),
}).strict();

const createBody = z.object({
  headName: z.string().trim().min(2).max(120),
  phone: z.string().regex(/^[6-9]\d{9}$/),
  preferredLanguage: z.enum(["or", "en", "hi"]).default("or"),
  villageCode: z.string().regex(/^\d{1,12}$/),
  waterSourceId: databaseId.optional(),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  sex: z.enum(["female", "male", "other"]),
  skills: z.array(z.string().trim().min(1).max(80)).max(20).default([]),
  consentAccepted: z.literal(true),
}).strict();

const jsonLimit = bodyLimit({ maxSize: 32 * 1024, onError: (c) => c.json({ error: "PAYLOAD_TOO_LARGE" }, 413) });

export const householdRoutes = new Hono();
householdRoutes.use("*", async (c, next) => {
  c.header("Cache-Control", "private, no-store");
  await next();
});

householdRoutes.get("/", (c) => handle(c, async () => {
  const { user } = await requireUser(c);
  return c.json(await listHouseholds(user, queryInput(c, listQuery)));
}));

householdRoutes.post("/", jsonLimit, (c) => handle(c, async () => {
  const { user } = await requireUser(c);
  const input = await jsonInput(c, createBody);
  return c.json(await createHousehold(user, input), 201);
}));

householdRoutes.get("/water-options/:villageCode", (c) => handle(c, async () => {
  const { user } = await requireUser(c);
  const params = z.object({ villageCode: z.string().regex(/^\d{1,12}$/) }).safeParse(c.req.param());
  if (!params.success) throw new HttpError(400, "INVALID_INPUT");
  const query = queryInput(c, z.object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
    cursor: databaseId.optional(),
  }).strict());
  return c.json(await listWaterSourceOptions(user, params.data.villageCode, query.limit, query.cursor));
}));

householdRoutes.get("/:id", (c) => handle(c, async () => {
  const { user } = await requireUser(c);
  const params = z.object({ id: databaseId }).safeParse(c.req.param());
  if (!params.success) throw new HttpError(400, "INVALID_INPUT");
  return c.json(await getHouseholdDetail(user, params.data.id));
}));
