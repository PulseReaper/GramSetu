import { and, eq, max } from "drizzle-orm";
import { nutritionScreenings } from "@db/schema";
import type { getDb } from "./connection";

type Database = ReturnType<typeof getDb>;

export function latestNutritionMeasurements(db: Database) {
  return db.select({
    memberId: nutritionScreenings.memberId,
    measuredAt: max(nutritionScreenings.measuredAt).as("latest_measured_at"),
  }).from(nutritionScreenings)
    .groupBy(nutritionScreenings.memberId)
    .as("latest_nutrition_measurements");
}

export function isLatestNutritionMeasurement(latest: ReturnType<typeof latestNutritionMeasurements>) {
  return and(
    eq(nutritionScreenings.memberId, latest.memberId),
    eq(nutritionScreenings.measuredAt, latest.measuredAt),
  );
}
