import { and, asc, eq, gt, like, or, type SQL } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { locations } from "@db/schema";
import { getDb } from "../queries/connection";
import { handle, queryInput } from "./http";

const childrenQuery = z.object({
  level: z.enum(["district", "block", "gp", "village"]),
  parentCode: z.string().regex(/^\d{1,20}$/).optional(),
  q: z.string().trim().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.string().regex(/^\d{1,20}$/).optional(),
}).strict().superRefine((value, ctx) => {
  if (value.level !== "district" && !value.parentCode) {
    ctx.addIssue({ code: "custom", path: ["parentCode"], message: "parentCode is required below district level" });
  }
});

export const locationRoutes = new Hono();
locationRoutes.get("/children", (c) => handle(c, async () => {
  const query = queryInput(c, childrenQuery);
  const parentCode = query.level === "district" ? "21" : query.parentCode!;
  const conditions: SQL[] = [
    eq(locations.level, query.level),
    eq(locations.parentCode, parentCode),
    eq(locations.stateCode, "21"),
  ];
  if (query.q) {
    const term = `%${query.q}%`;
    conditions.push(or(like(locations.nameEn, term), like(locations.nameOr, term))!);
  }
  if (query.cursor) conditions.push(gt(locations.code, query.cursor));

  const rows = await getDb().select({
    code: locations.code,
    nameEn: locations.nameEn,
    nameOr: locations.nameOr,
    level: locations.level,
    parentCode: locations.parentCode,
    transliterationReviewed: locations.transliterationReviewed,
    hierarchyReviewed: locations.hierarchyReviewed,
    stateCode: locations.stateCode,
    districtCode: locations.districtCode,
    blockCode: locations.blockCode,
    gpCode: locations.gpCode,
    villageCode: locations.villageCode,
  }).from(locations)
    .where(and(...conditions))
    .orderBy(asc(locations.code))
    .limit(query.limit + 1);
  const items = rows.slice(0, query.limit);
  return c.json({
    items,
    nextCursor: rows.length > query.limit ? items.at(-1)?.code ?? null : null,
  });
}));
