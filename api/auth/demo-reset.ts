import { and, eq, inArray, ne } from "drizzle-orm";
import { seedDatabase } from "@db/seed";
import { demoAuthId, DEMO_ACCOUNT_EMAILS } from "@db/seed-auth";
import { auditLogs, authRateLimits, otpChallenges, sessions, users, userVillageAssignments } from "@db/schema";
import type { AuthUser } from "../../server/authz";
import { getDb } from "../queries/connection";
import { HttpError } from "../routes/http";
import { auditValues } from "./audit";
import { demoModeEnabled } from "./config";
import { hashIp, requestIp } from "./identifiers";

export async function resetDemoData(actor: AuthUser, sessionId: string, req: Request) {
  if (!demoModeEnabled()) throw new HttpError(404, "NOT_FOUND");
  const counts = await seedDatabase({ overwriteSeed: true, log: false });
  const db = getDb();
  const demoUsers = await db.select({ id: users.id, role: users.role }).from(users).where(
    inArray(users.email, [...DEMO_ACCOUNT_EMAILS, "pending.asha@gramsetu.example"]),
  );
  const demoUserIds = demoUsers.map((user) => user.id);

  await db.transaction(async (tx) => {
    if (demoUserIds.length > 0) {
      await tx.delete(sessions).where(and(inArray(sessions.userId, demoUserIds), ne(sessions.id, sessionId)));
      await tx.delete(otpChallenges).where(inArray(otpChallenges.userId, demoUserIds));
    }
    await tx.delete(authRateLimits);
    const ashaId = demoAuthId("user", "asha@gramsetu.example");
    await tx.delete(userVillageAssignments).where(and(
      eq(userVillageAssignments.userId, ashaId),
      ne(userVillageAssignments.id, demoAuthId("assignment", ashaId)),
    ));
    await tx.insert(auditLogs).values(auditValues({
      actor,
      action: "admin.demo_reset",
      resourceType: "admin",
      metadata: { restored: counts, preservedSessionId: sessionId, unrelatedSignupsPreserved: true },
      ipHash: hashIp(requestIp(req)),
    }));
  });
  return counts;
}
