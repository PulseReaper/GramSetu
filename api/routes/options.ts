import { and, asc, eq, gt, like, or, type SQL } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { facilities, schools } from "@db/schema";
import { getDb } from "../queries/connection";
import { handle, queryInput } from "./http";

const databaseId = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
const optionQuery = z.object({
  districtCode: z.string().regex(/^\d{1,12}$/),
  q: z.string().trim().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: databaseId.optional(),
}).strict();

export const optionRoutes = new Hono();

optionRoutes.get("/facilities", (c) => handle(c, async () => {
  const query = queryInput(c, optionQuery);
  const conditions: SQL[] = [eq(facilities.districtCode, query.districtCode)];
  if (query.q) conditions.push(or(like(facilities.nameEn, `%${query.q}%`), like(facilities.code, `%${query.q}%`))!);
  if (query.cursor) conditions.push(gt(facilities.id, query.cursor));
  const rows = await getDb().select({
    id: facilities.id,
    code: facilities.code,
    nameEn: facilities.nameEn,
    kind: facilities.kind,
    districtCode: facilities.districtCode,
    blockCode: facilities.blockCode,
    gpCode: facilities.gpCode,
    villageCode: facilities.villageCode,
  }).from(facilities).where(and(...conditions)).orderBy(asc(facilities.id)).limit(query.limit + 1);
  const items = rows.slice(0, query.limit);
  return c.json({ items, nextCursor: rows.length > query.limit ? items.at(-1)?.id ?? null : null });
}));

optionRoutes.get("/schools", (c) => handle(c, async () => {
  const query = queryInput(c, optionQuery);
  const conditions: SQL[] = [eq(schools.districtCode, query.districtCode)];
  if (query.q) conditions.push(or(like(schools.nameEn, `%${query.q}%`), like(schools.code, `%${query.q}%`))!);
  if (query.cursor) conditions.push(gt(schools.id, query.cursor));
  const rows = await getDb().select({
    id: schools.id,
    code: schools.code,
    nameEn: schools.nameEn,
    districtCode: schools.districtCode,
    blockCode: schools.blockCode,
    gpCode: schools.gpCode,
    villageCode: schools.villageCode,
  }).from(schools).where(and(...conditions)).orderBy(asc(schools.id)).limit(query.limit + 1);
  const items = rows.slice(0, query.limit);
  return c.json({ items, nextCursor: rows.length > query.limit ? items.at(-1)?.id ?? null : null });
}));
