import { randomUUID } from "node:crypto";
import { and, desc, eq, inArray, isNotNull, isNull, lt, or, type SQL } from "drizzle-orm";
import { auditLogs, facilities, locations, schools, sessions, staffRequests, users, userVillageAssignments } from "@db/schema";
import { canAccess, type AuthUser, type LocationScope, type UserRole } from "../../server/authz";
import { getDb } from "../queries/connection";
import { HttpError } from "../routes/http";
import { auditValues } from "./audit";
import { hashIp, requestIp } from "./identifiers";

function requestScope(row: LocationScope & { stateCode: string }): LocationScope & { stateCode: string } {
  return {
    stateCode: row.stateCode,
    districtCode: row.districtCode,
    blockCode: row.blockCode,
    gpCode: row.gpCode,
    villageCode: row.villageCode,
  };
}

function listScope(user: AuthUser): SQL {
  if (user.role === "super_admin") return eq(staffRequests.stateCode, user.stateCode ?? "21");
  if (user.role === "district_officer" && user.districtCode) return eq(staffRequests.districtCode, user.districtCode);
  if (user.role === "block_officer" && user.districtCode && user.blockCode) {
    return and(eq(staffRequests.districtCode, user.districtCode), eq(staffRequests.blockCode, user.blockCode))!;
  }
  throw new HttpError(403, "NO_ACCESS");
}

export async function listStaffRequests(user: AuthUser, input: {
  status: "pending" | "approved" | "rejected";
  limit: number;
  cursor?: string;
}) {
  if (!canAccess(user, "staff_request.read", { kind: "staff_request", scope: user })) throw new HttpError(403, "NO_ACCESS");
  const db = getDb();
  const conditions: SQL[] = [listScope(user)];
  if (input.status === "pending") conditions.push(isNull(staffRequests.reviewedAt)!);
  if (input.status === "approved") conditions.push(isNotNull(staffRequests.reviewedAt)!, eq(users.status, "active"));
  if (input.status === "rejected") conditions.push(isNotNull(staffRequests.reviewedAt)!, eq(users.status, "rejected"));

  if (input.cursor) {
    const [cursor] = await db.select().from(staffRequests).where(eq(staffRequests.id, input.cursor)).limit(1);
    if (!cursor) throw new HttpError(400, "INVALID_CURSOR");
    conditions.push(or(
      lt(staffRequests.createdAt, cursor.createdAt),
      and(eq(staffRequests.createdAt, cursor.createdAt), lt(staffRequests.id, cursor.id)),
    )!);
  }

  const rows = await db.select({ request: staffRequests, user: {
    id: users.id,
    fullName: users.fullName,
    email: users.email,
    phone: users.phone,
    role: users.role,
    status: users.status,
    contactVerifiedAt: users.contactVerifiedAt,
    facilityId: users.facilityId,
    schoolId: users.schoolId,
  } })
    .from(staffRequests)
    .innerJoin(users, eq(users.id, staffRequests.userId))
    .where(and(...conditions))
    .orderBy(desc(staffRequests.createdAt), desc(staffRequests.id))
    .limit(input.limit + 1);
  const page = rows.slice(0, input.limit);
  return {
    items: page.map(({ request, user: applicant }) => ({
      id: request.id,
      requestedRole: request.requestedRole,
      reason: request.reason,
      reviewedAt: request.reviewedAt,
      reviewNote: request.reviewNote,
      scope: requestScope(request),
      applicant,
    })),
    nextCursor: rows.length > input.limit ? page.at(-1)?.request.id ?? null : null,
  };
}

function assertReviewScope(reviewer: AuthUser, scope: LocationScope): void {
  if (!canAccess(reviewer, "staff_request.approve", { kind: "staff_request", scope })) {
    throw new HttpError(403, "NO_ACCESS");
  }
}

export async function reviewStaffRequest(reviewer: AuthUser, input: {
  requestId: string;
  decision: "approved" | "rejected";
  reviewNote?: string;
  villageCodes?: string[];
  facilityId?: string;
  schoolId?: string;
  req: Request;
}): Promise<{ requestId: string; userId: string; status: "active" | "rejected" }> {
  const db = getDb();
  return db.transaction(async (tx) => {
    const [row] = await tx.select({ request: staffRequests, user: users })
      .from(staffRequests)
      .innerJoin(users, eq(users.id, staffRequests.userId))
      .where(eq(staffRequests.id, input.requestId))
      .limit(1)
      .for("update");
    if (!row) throw new HttpError(404, "STAFF_REQUEST_NOT_FOUND");
    assertReviewScope(reviewer, requestScope(row.request));
    if (row.request.reviewedAt || row.user.status !== "pending") throw new HttpError(409, "STAFF_REQUEST_ALREADY_REVIEWED");
    if (reviewer.id === row.user.id) throw new HttpError(403, "SELF_APPROVAL_NOT_ALLOWED");

    const now = new Date();
    const status = input.decision === "approved" ? "active" as const : "rejected" as const;
    const userUpdate: Partial<typeof users.$inferInsert> = { status };
    let assignmentRows: Array<typeof userVillageAssignments.$inferInsert> = [];

    if (status === "active") {
      if (!row.user.contactVerifiedAt) throw new HttpError(409, "CONTACT_VERIFICATION_REQUIRED");
      const role = row.request.requestedRole as UserRole;
      if (role !== row.user.role || role === "super_admin" || role === "citizen") throw new HttpError(409, "INVALID_STAFF_ROLE");
      if (role === "asha") {
        const villageCodes = [...new Set(input.villageCodes ?? [])];
        if (villageCodes.length === 0) throw new HttpError(400, "ASHA_VILLAGES_REQUIRED");
        const villages = await tx.select().from(locations).where(and(eq(locations.level, "village"), inArray(locations.code, villageCodes)));
        if (villages.length !== villageCodes.length) throw new HttpError(400, "INVALID_VILLAGE_ASSIGNMENT");
        for (const village of villages) {
          const scope = requestScope(village);
          if (village.districtCode !== row.request.districtCode) throw new HttpError(400, "ASSIGNMENT_OUTSIDE_REQUEST_DISTRICT");
          assertReviewScope(reviewer, scope);
        }
        const first = villages[0];
        Object.assign(userUpdate, requestScope(first));
        await tx.delete(userVillageAssignments).where(eq(userVillageAssignments.userId, row.user.id));
        assignmentRows = villages.map((village) => ({
          id: randomUUID(),
          userId: row.user.id,
          assignedBy: reviewer.id,
          ...requestScope(village),
        }));
      } else if (role === "doctor") {
        const facilityId = input.facilityId ?? row.user.facilityId;
        if (!facilityId) throw new HttpError(400, "DOCTOR_FACILITY_REQUIRED");
        const [facility] = await tx.select().from(facilities).where(eq(facilities.id, facilityId)).limit(1);
        if (!facility || facility.districtCode !== row.request.districtCode) throw new HttpError(400, "INVALID_FACILITY_ASSIGNMENT");
        assertReviewScope(reviewer, requestScope(facility));
        Object.assign(userUpdate, requestScope(facility), { facilityId, schoolId: null });
      } else if (role === "teacher") {
        const schoolId = input.schoolId ?? row.user.schoolId;
        if (!schoolId) throw new HttpError(400, "TEACHER_SCHOOL_REQUIRED");
        const [school] = await tx.select().from(schools).where(eq(schools.id, schoolId)).limit(1);
        if (!school || school.districtCode !== row.request.districtCode) throw new HttpError(400, "INVALID_SCHOOL_ASSIGNMENT");
        assertReviewScope(reviewer, requestScope(school));
        Object.assign(userUpdate, requestScope(school), { schoolId, facilityId: null });
      }
    }

    await tx.update(users).set(userUpdate).where(eq(users.id, row.user.id));
    if (assignmentRows.length > 0) await tx.insert(userVillageAssignments).values(assignmentRows);
    if (status === "rejected") await tx.delete(sessions).where(eq(sessions.userId, row.user.id));
    await tx.update(staffRequests).set({
      reviewedBy: reviewer.id,
      reviewedAt: now,
      reviewNote: input.reviewNote ?? null,
    }).where(eq(staffRequests.id, row.request.id));
    await tx.insert(auditLogs).values(auditValues({
      actor: reviewer,
      action: `staff_request.${input.decision}`,
      resourceType: "staff_request",
      resourceId: row.request.id,
      metadata: {
        userId: row.user.id,
        requestedRole: row.request.requestedRole,
        villageCodes: input.villageCodes,
        facilityId: input.facilityId,
        schoolId: input.schoolId,
      },
      ipHash: hashIp(requestIp(input.req)),
    }));
    return { requestId: row.request.id, userId: row.user.id, status };
  });
}
