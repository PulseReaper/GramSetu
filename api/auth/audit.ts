import { randomUUID } from "node:crypto";
import type { AuthUser } from "../../server/authz";
import type { auditLogs } from "@db/schema";

type AuditInsert = typeof auditLogs.$inferInsert;

export function auditValues(input: {
  actor: Pick<AuthUser, "id" | "stateCode" | "districtCode" | "blockCode" | "gpCode" | "villageCode"> | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  metadata?: Record<string, unknown>;
  ipHash?: string | null;
}): AuditInsert {
  return {
    id: randomUUID(),
    actorUserId: input.actor?.id ?? null,
    action: input.action,
    resourceType: input.resourceType,
    resourceId: input.resourceId ?? null,
    metadataJson: input.metadata ?? null,
    ipHash: input.ipHash ?? null,
    stateCode: input.actor?.stateCode ?? "21",
    districtCode: input.actor?.districtCode ?? null,
    blockCode: input.actor?.blockCode ?? null,
    gpCode: input.actor?.gpCode ?? null,
    villageCode: input.actor?.villageCode ?? null,
  };
}
