import { describe, expect, it } from "vitest";
import { assessWater } from "@/lib/health";
import type { CreateWaterTestInput } from "./types";
import {
  createWaterTestSchema,
  isDuplicateEntryError,
  isSameTestRequest,
  storedReadingValues,
  waterListQuerySchema,
} from "./validation";

const sourceId = "4a64d105-e879-46f1-905f-e1b4435d7885";
const validInput: CreateWaterTestInput = {
  waterSourceId: sourceId,
  idempotencyKey: "browser-request-0001",
  readings: { ph: 6.5, tds: 500, fluoride: 1, arsenic: 0.01, iron: 1, ecoli: 0 },
};

describe("water test validation", () => {
  it("accepts inclusive BIS screening boundaries and all six readings", () => {
    expect(createWaterTestSchema.parse(validInput)).toEqual(validInput);
    expect(assessWater(validInput.readings)).toEqual([]);
  });

  it("returns every persisted BIS failure label", () => {
    const readings = { ph: 9.2, tds: 501, fluoride: 1.001, arsenic: 0.0101, iron: 1.001, ecoli: 1 };
    expect(createWaterTestSchema.parse({ ...validInput, readings }).readings).toEqual(readings);
    expect(assessWater(readings)).toEqual(["pH", "TDS", "Fluoride", "Arsenic", "Iron", "E. coli"]);
  });

  it.each([
    ["missing reading", { ...validInput, readings: { ...validInput.readings, iron: undefined } }],
    ["negative reading", { ...validInput, readings: { ...validInput.readings, arsenic: -0.001 } }],
    ["pH outside measurable range", { ...validInput, readings: { ...validInput.readings, ph: 14.01 } }],
    ["fractional E. coli count", { ...validInput, readings: { ...validInput.readings, ecoli: 0.5 } }],
    ["excess decimal precision", { ...validInput, readings: { ...validInput.readings, arsenic: 0.00001 } }],
    ["unknown field", { ...validInput, unexpected: true }],
    ["non-finite reading", { ...validInput, readings: { ...validInput.readings, ph: Number.POSITIVE_INFINITY } }],
    ["invalid source id", { ...validInput, waterSourceId: "DEMO-SOURCE" }],
    ["short idempotency key", { ...validInput, idempotencyKey: "short" }],
  ])("rejects %s", (_name, input) => {
    expect(createWaterTestSchema.safeParse(input).success).toBe(false);
  });

  it("only accepts a numeric village filter", () => {
    expect(waterListQuerySchema.parse({ villageCode: "408863" })).toEqual({ villageCode: "408863" });
    expect(waterListQuerySchema.safeParse({ villageCode: "410244 OR 1=1" }).success).toBe(false);
    expect(waterListQuerySchema.safeParse({ status: "unsafe" }).success).toBe(false);
  });
});

describe("water idempotency comparison", () => {
  it("canonicalizes decimal values exactly as persisted", () => {
    expect(storedReadingValues(validInput.readings)).toEqual({
      ph: "6.50",
      tdsMgL: "500.00",
      fluorideMgL: "1.000",
      arsenicMgL: "0.0100",
      ironMgL: "1.000",
      ecoliCfu100ml: 0,
    });
  });

  it("accepts the same source and canonical readings", () => {
    const stored = { waterSourceId: sourceId, ...storedReadingValues(validInput.readings) };
    expect(isSameTestRequest(stored, validInput)).toBe(true);
  });

  it("rejects a changed source or any changed reading", () => {
    const stored = { waterSourceId: sourceId, ...storedReadingValues(validInput.readings) };
    expect(isSameTestRequest(stored, { ...validInput, waterSourceId: "5a64d105-e879-46f1-905f-e1b4435d7885" })).toBe(false);
    for (const key of Object.keys(validInput.readings) as Array<keyof CreateWaterTestInput["readings"]>) {
      const readings = { ...validInput.readings, [key]: validInput.readings[key] + (key === "ecoli" ? 1 : 0.01) };
      expect(isSameTestRequest(stored, { ...validInput, readings })).toBe(false);
    }
  });

  it("recognizes mysql duplicate errors wrapped as causes", () => {
    expect(isDuplicateEntryError(new Error("write failed", { cause: { code: "ER_DUP_ENTRY" } }))).toBe(true);
    expect(isDuplicateEntryError({ cause: { errno: 1062 } })).toBe(true);
    expect(isDuplicateEntryError(new Error("connection lost"))).toBe(false);
  });
});
