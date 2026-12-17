import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { createWaterTest, listWater } from "../water/service";
import { createWaterTestSchema, waterListQuerySchema } from "../water/validation";
import { handle, jsonInput, queryInput, requireUser } from "./http";

const jsonLimit = bodyLimit({
  maxSize: 16 * 1024,
  onError: (c) => c.json({ error: "PAYLOAD_TOO_LARGE" }, 413),
});

export const waterRoutes = new Hono();
waterRoutes.use("*", async (c, next) => {
  c.header("Cache-Control", "private, no-store");
  await next();
});

waterRoutes.get("/", (c) => handle(c, async () => {
  const { user } = await requireUser(c);
  const query = queryInput(c, waterListQuerySchema);
  return c.json(await listWater(user, query.villageCode));
}));

waterRoutes.post("/tests", jsonLimit, (c) => handle(c, async () => {
  const { user } = await requireUser(c);
  const input = await jsonInput(c, createWaterTestSchema);
  const result = await createWaterTest(user, input);
  return c.json(result, result.idempotent ? 200 : 201);
}));
