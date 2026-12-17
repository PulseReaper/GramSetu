import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { createSupportTicket, listSupportTickets, resolveSupportTicket } from "../support/service";
import { handle, HttpError, jsonInput, queryInput, requireUser } from "./http";

const databaseId = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
const listQuery = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(10),
  cursor: z.string().max(200).optional(),
}).strict();
const createBody = z.object({
  category: z.string().trim().min(2).max(80),
  description: z.string().trim().min(12).max(5000),
  page: z.string().trim().min(1).max(180).optional(),
  idempotencyKey: z.string().trim().min(8).max(100),
}).strict();
const resolveBody = z.preprocess((value) => value === null ? {} : value, z.object({}).strict());
const ticketParams = z.object({ id: databaseId }).strict();
const jsonLimit = bodyLimit({ maxSize: 32 * 1024, onError: (c) => c.json({ error: "PAYLOAD_TOO_LARGE" }, 413) });

export const supportRoutes = new Hono();
supportRoutes.use("*", async (c, next) => {
  c.header("Cache-Control", "private, no-store");
  await next();
});

supportRoutes.get("/", (c) => handle(c, async () => {
  const { user } = await requireUser(c);
  return c.json(await listSupportTickets(user, queryInput(c, listQuery)));
}));

supportRoutes.post("/", jsonLimit, (c) => handle(c, async () => {
  const { user } = await requireUser(c);
  const input = await jsonInput(c, createBody);
  const result = await createSupportTicket(user, input);
  return c.json(result.ticket, result.created ? 201 : 200);
}));

supportRoutes.post("/:id/resolve", jsonLimit, (c) => handle(c, async () => {
  const { user } = await requireUser(c);
  const params = ticketParams.safeParse(c.req.param());
  if (!params.success) throw new HttpError(400, "INVALID_INPUT");
  await jsonInput(c, resolveBody);
  return c.json(await resolveSupportTicket(user, params.data.id));
}));
