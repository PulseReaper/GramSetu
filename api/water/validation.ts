import { z } from "zod";
import type { CreateWaterTestInput, WaterReadingsInput } from "./types";

const databaseId = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);

function decimalReading(maximum: number, decimalPlaces: number) {
  const factor = 10 ** decimalPlaces;
  return z.number().finite().min(0).max(maximum).refine(
    (value) => Math.abs(value * factor - Math.round(value * factor)) < 1e-7,
    { message: `Must have at most ${decimalPlaces} decimal places` },
  );
}

export const waterReadingsSchema = z.object({
  ph: decimalReading(14, 2),
  tds: decimalReading(100_000, 2),
  fluoride: decimalReading(100, 3),
  arsenic: decimalReading(10, 4),
  iron: decimalReading(100, 3),
  ecoli: z.number().int().min(0).max(1_000_000),
}).strict();

export const createWaterTestSchema = z.object({
  waterSourceId: databaseId,
  readings: waterReadingsSchema,
  idempotencyKey: z.string().trim().min(8).max(100),
}).strict();

export const waterListQuerySchema = z.object({
  villageCode: z.string().regex(/^\d{1,12}$/).optional(),
}).strict();

export interface StoredWaterReadings {
  ph: string | number;
  tdsMgL: string | number;
  fluorideMgL: string | number;
  arsenicMgL: string | number;
  ironMgL: string | number;
  ecoliCfu100ml: number;
}

/** Canonical decimal strings prevent lossy float comparisons and match the DB columns. */
export function storedReadingValues(readings: WaterReadingsInput) {
  return {
    ph: readings.ph.toFixed(2),
    tdsMgL: readings.tds.toFixed(2),
    fluorideMgL: readings.fluoride.toFixed(3),
    arsenicMgL: readings.arsenic.toFixed(4),
    ironMgL: readings.iron.toFixed(3),
    ecoliCfu100ml: readings.ecoli,
  };
}

export function readingsFromStored(test: StoredWaterReadings): WaterReadingsInput {
  return {
    ph: Number(test.ph),
    tds: Number(test.tdsMgL),
    fluoride: Number(test.fluorideMgL),
    arsenic: Number(test.arsenicMgL),
    iron: Number(test.ironMgL),
    ecoli: test.ecoliCfu100ml,
  };
}

export function isSameTestRequest(
  stored: StoredWaterReadings & { waterSourceId: string },
  input: CreateWaterTestInput,
): boolean {
  if (stored.waterSourceId !== input.waterSourceId) return false;
  const expected = storedReadingValues(input.readings);
  return (Object.keys(expected) as Array<keyof StoredWaterReadings>).every(
    (key) => String(stored[key]) === String(expected[key]),
  );
}

export function isDuplicateEntryError(error: unknown): boolean {
  let current = error;
  for (let depth = 0; depth < 5 && current; depth += 1) {
    if (typeof current === "object") {
      const candidate = current as { code?: unknown; errno?: unknown; cause?: unknown };
      if (candidate.code === "ER_DUP_ENTRY" || candidate.errno === 1062) return true;
      current = candidate.cause;
    } else {
      current = null;
    }
  }
  return false;
}
