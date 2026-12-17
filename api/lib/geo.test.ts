import { describe, expect, it } from "vitest";
import { haversineDistanceKm } from "./geo";

describe("haversineDistanceKm", () => {
  it("returns zero for the same coordinates", () => {
    const point = { latitude: 20.2961, longitude: 85.8245 };
    expect(haversineDistanceKm(point, point)).toBe(0);
  });

  it("orders facilities by real geographic distance", () => {
    const household = { latitude: 20.2961, longitude: 85.8245 };
    const cuttack = { latitude: 20.4625, longitude: 85.883 };
    const puri = { latitude: 19.8135, longitude: 85.8312 };
    expect(haversineDistanceKm(household, cuttack)).toBeLessThan(haversineDistanceKm(household, puri));
    expect(haversineDistanceKm(household, cuttack)).toBeGreaterThan(15);
    expect(haversineDistanceKm(household, cuttack)).toBeLessThan(30);
  });
});
