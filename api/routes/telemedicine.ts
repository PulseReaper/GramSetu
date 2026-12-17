import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import {
  createTelemedicineCase,
  listTelemedicineCases,
  replyToTelemedicineCase,
} from "../telemedicine/service";
import { handle, HttpError, jsonInput, queryInput, requireUser } from "./http";

const databaseId = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
const listQuery = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().max(200).optional(),
}).strict();
const createBody = z.object({
  householdId: databaseId,
  memberId: databaseId,
  chiefComplaint: z.string().trim().min(8).max(5000),
  vitals: z.string().trim().min(1).max(2000),
  callbackRequested: z.boolean().default(false),
  idempotencyKey: z.string().trim().min(8).max(100),
}).strict();
const replyBody = z.object({
  body: z.string().trim().min(6).max(5000),
  idempotencyKey: z.string().trim().min(8).max(100),
}).strict();
const jsonLimit = bodyLimit({
  maxSize: 24 * 1024,
  onError: (c) => c.json({ error: "PAYLOAD_TOO_LARGE" }, 413),
});

export const telemedicineRoutes = new Hono();
telemedicineRoutes.use("*", async (c, next) => {
  c.header("Cache-Control", "private, no-store");
  await next();
});

telemedicineRoutes.get("/", (c) => handle(c, async () => {
  const { user } = await requireUser(c);
  return c.json(await listTelemedicineCases(user, queryInput(c, listQuery)));
}));

telemedicineRoutes.post("/", jsonLimit, (c) => handle(c, async () => {
  const { user } = await requireUser(c);
  const input = await jsonInput(c, createBody);
  const result = await createTelemedicineCase(user, input);
  return c.json(result.item, result.created ? 201 : 200);
}));

telemedicineRoutes.post("/:id/replies", jsonLimit, (c) => handle(c, async () => {
  const { user } = await requireUser(c);
  const params = z.object({ id: databaseId }).strict().safeParse(c.req.param());
  if (!params.success) throw new HttpError(400, "INVALID_INPUT");
  const input = await jsonInput(c, replyBody);
  const result = await replyToTelemedicineCase(user, { ...input, caseId: params.data.id });
  return c.json(result.item, result.created ? 201 : 200);
}));
