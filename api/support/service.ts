import { randomUUID } from "node:crypto";
import { and, desc, eq, lt, or, type SQL } from "drizzle-orm";
import { auditLogs, outbox, supportTickets, users } from "@db/schema";
import { canAccess, type AuthUser, type LocationScope } from "../../server/authz";
import { auditValues } from "../auth/audit";
import { triggerOutboxAfterWrite } from "../jobs/trigger";
import { getDb } from "../queries/connection";
import { HttpError } from "../routes/http";

type SupportTicketRow = typeof supportTickets.$inferSelect;
type JoinedTicket = {
  ticket: SupportTicketRow;
  requesterName: string;
  requesterEmail: string | null;
};

export interface SupportTicket {
  id: string;
  category: string;
  description: string;
  page: string | null;
  status: "open" | "assigned" | "resolved";
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
  requester?: {
    name: string;
    email: string | null;
  };
}

export interface SupportTicketList {
  items: SupportTicket[];
  nextCursor: string | null;
}

export interface ListSupportTicketsInput {
  limit: number;
  cursor?: string;
}

export interface CreateSupportTicketInput {
  category: string;
  description: string;
  page?: string;
  idempotencyKey: string;
}

function isSupportStaff(user: AuthUser): boolean {
  return user.role === "super_admin" || user.role === "district_officer";
}

function scopeOf(row: LocationScope & { stateCode: string }): LocationScope & { stateCode: string } {
  return {
    stateCode: row.stateCode,
    districtCode: row.districtCode ?? null,
    blockCode: row.blockCode ?? null,
    gpCode: row.gpCode ?? null,
    villageCode: row.villageCode ?? null,
  };
}

function scopeOfUser(user: AuthUser): LocationScope & { stateCode: string } {
  return scopeOf({ ...user, stateCode: user.stateCode ?? "21" });
}

function ticketDto(row: JoinedTicket, viewer: AuthUser): SupportTicket {
  const dto: SupportTicket = {
    id: row.ticket.id,
    category: row.ticket.category,
    description: row.ticket.description,
    page: row.ticket.page,
    status: row.ticket.status,
    createdAt: row.ticket.createdAt.toISOString(),
    updatedAt: row.ticket.updatedAt.toISOString(),
    resolvedAt: row.ticket.resolvedAt?.toISOString() ?? null,
  };
  if (isSupportStaff(viewer)) {
    dto.requester = { name: row.requesterName, email: row.requesterEmail };
  }
  return dto;
}

async function findTicket(id: string): Promise<JoinedTicket | undefined> {
  const [row] = await getDb().select({
    ticket: supportTickets,
    requesterName: users.fullName,
    requesterEmail: users.email,
  }).from(supportTickets)
    .innerJoin(users, eq(users.id, supportTickets.requesterUserId))
    .where(eq(supportTickets.id, id))
    .limit(1);
  return row;
}

async function findTicketByKey(idempotencyKey: string): Promise<JoinedTicket | undefined> {
  const [row] = await getDb().select({
    ticket: supportTickets,
    requesterName: users.fullName,
    requesterEmail: users.email,
  }).from(supportTickets)
    .innerJoin(users, eq(users.id, supportTickets.requesterUserId))
    .where(eq(supportTickets.idempotencyKey, idempotencyKey))
    .limit(1);
  return row;
}

function sameRequest(ticket: SupportTicketRow, user: AuthUser, input: CreateSupportTicketInput): boolean {
  return ticket.requesterUserId === user.id
    && ticket.category === input.category
    && ticket.description === input.description
    && ticket.page === (input.page ?? null);
}

function existingTicket(row: JoinedTicket, user: AuthUser, input: CreateSupportTicketInput): JoinedTicket {
  if (!sameRequest(row.ticket, user, input)) throw new HttpError(409, "IDEMPOTENCY_KEY_CONFLICT");
  return row;
}

function duplicateEntry(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const candidate = error as { code?: unknown; errno?: unknown; cause?: unknown };
  return candidate.code === "ER_DUP_ENTRY" || candidate.errno === 1062 || duplicateEntry(candidate.cause);
}

function decodeCursor(cursor: string): { createdAt: Date; id: string } {
  const separator = cursor.lastIndexOf(".");
  const milliseconds = separator > 0 ? Number(cursor.slice(0, separator)) : Number.NaN;
  const id = separator > 0 ? cursor.slice(separator + 1) : "";
  const createdAt = new Date(milliseconds);
  if (!Number.isSafeInteger(milliseconds) || Number.isNaN(createdAt.getTime())
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    throw new HttpError(400, "INVALID_CURSOR");
  }
  return { createdAt, id };
}

function encodeCursor(ticket: SupportTicketRow): string {
  return `${ticket.createdAt.getTime()}.${ticket.id}`;
}

export async function listSupportTickets(user: AuthUser, input: ListSupportTicketsInput): Promise<SupportTicketList> {
  const staff = isSupportStaff(user);
  const scopedStaffQueue = staff && (user.role === "super_admin" || Boolean(user.districtCode));
  const scope = scopeOfUser(user);
  const resource = scopedStaffQueue
    ? { kind: "support_ticket" as const, scope }
    : { kind: "support_ticket" as const, ownerUserId: user.id, scope };
  if (!canAccess(user, "support_ticket.read", resource)) throw new HttpError(403, "NO_ACCESS");

  const conditions: SQL[] = [];
  if (!scopedStaffQueue) {
    conditions.push(eq(supportTickets.requesterUserId, user.id));
  } else if (user.role === "super_admin") {
    conditions.push(eq(supportTickets.stateCode, scope.stateCode));
  } else {
    if (!user.districtCode) throw new HttpError(403, "NO_ACCESS");
    conditions.push(eq(supportTickets.stateCode, scope.stateCode), eq(supportTickets.districtCode, user.districtCode));
  }
  if (input.cursor) {
    const cursor = decodeCursor(input.cursor);
    const before = or(
      lt(supportTickets.createdAt, cursor.createdAt),
      and(eq(supportTickets.createdAt, cursor.createdAt), lt(supportTickets.id, cursor.id)),
    );
    if (before) conditions.push(before);
  }

  const rows = await getDb().select({
    ticket: supportTickets,
    requesterName: users.fullName,
    requesterEmail: users.email,
  }).from(supportTickets)
    .innerJoin(users, eq(users.id, supportTickets.requesterUserId))
    .where(and(...conditions))
    .orderBy(desc(supportTickets.createdAt), desc(supportTickets.id))
    .limit(input.limit + 1);
  const page = rows.slice(0, input.limit);
  return {
    items: page.map((row) => ticketDto(row, user)),
    nextCursor: rows.length > input.limit && page.length ? encodeCursor(page.at(-1)!.ticket) : null,
  };
}

export async function createSupportTicket(user: AuthUser, input: CreateSupportTicketInput): Promise<{
  ticket: SupportTicket;
  created: boolean;
}> {
  const scope = scopeOfUser(user);
  if (!canAccess(user, "support_ticket.create", {
    kind: "support_ticket",
    ownerUserId: user.id,
    scope,
  })) throw new HttpError(403, "NO_ACCESS");

  const db = getDb();
  try {
    const result = await db.transaction(async (tx) => {
      const [existing] = await tx.select({
        ticket: supportTickets,
        requesterName: users.fullName,
        requesterEmail: users.email,
      }).from(supportTickets)
        .innerJoin(users, eq(users.id, supportTickets.requesterUserId))
        .where(eq(supportTickets.idempotencyKey, input.idempotencyKey))
        .limit(1)
        .for("update");
      if (existing) return { row: existingTicket(existing, user, input), eventId: null };

      const ticketId = randomUUID();
      const eventId = randomUUID();
      const now = new Date();
      await tx.insert(supportTickets).values({
        id: ticketId,
        requesterUserId: user.id,
        category: input.category,
        description: input.description,
        page: input.page ?? null,
        status: "open",
        idempotencyKey: input.idempotencyKey,
        ...scope,
      });
      await tx.insert(outbox).values({
        id: eventId,
        eventType: "SupportTicketCreated",
        aggregateType: "support_ticket",
        aggregateId: ticketId,
        householdId: user.householdId ?? null,
        payloadJson: {
          ticketId,
          requesterUserId: user.id,
          actorUserId: user.id,
          category: input.category,
        },
        status: "pending",
        attempts: 0,
        availableAt: now,
        idempotencyKey: `support_ticket.created:${ticketId}`,
        ...scope,
      });
      await tx.insert(auditLogs).values(auditValues({
        actor: user,
        action: "support_ticket.create",
        resourceType: "support_ticket",
        resourceId: ticketId,
        metadata: { category: input.category, idempotencyKey: input.idempotencyKey },
      }));
      return { ticketId, eventId };
    });

    if (result.eventId) await triggerOutboxAfterWrite(result.eventId);
    const row = "row" in result ? result.row : await findTicket(result.ticketId);
    if (!row) throw new HttpError(500, "SUPPORT_TICKET_NOT_VISIBLE");
    return { ticket: ticketDto(row, user), created: !("row" in result) };
  } catch (error) {
    if (!duplicateEntry(error)) throw error;
    const existing = await findTicketByKey(input.idempotencyKey);
    if (!existing) throw error;
    return { ticket: ticketDto(existingTicket(existing, user, input), user), created: false };
  }
}

export async function resolveSupportTicket(user: AuthUser, ticketId: string): Promise<SupportTicket> {
  const db = getDb();
  await db.transaction(async (tx) => {
    const [ticket] = await tx.select().from(supportTickets).where(eq(supportTickets.id, ticketId)).limit(1).for("update");
    if (!ticket) throw new HttpError(404, "SUPPORT_TICKET_NOT_FOUND");
    if (!canAccess(user, "support_ticket.resolve", {
      kind: "support_ticket",
      ownerUserId: ticket.requesterUserId,
      scope: scopeOf(ticket),
    })) throw new HttpError(403, "NO_ACCESS");
    if (ticket.status === "resolved") return;

    const now = new Date();
    await tx.update(supportTickets).set({
      status: "resolved",
      assignedToUserId: user.id,
      resolvedAt: now,
      updatedAt: now,
    }).where(eq(supportTickets.id, ticket.id));
    await tx.insert(auditLogs).values(auditValues({
      actor: user,
      action: "support_ticket.resolve",
      resourceType: "support_ticket",
      resourceId: ticket.id,
      metadata: { requesterUserId: ticket.requesterUserId, previousStatus: ticket.status },
    }));
  });

  const row = await findTicket(ticketId);
  if (!row) throw new HttpError(404, "SUPPORT_TICKET_NOT_FOUND");
  return ticketDto(row, user);
}
