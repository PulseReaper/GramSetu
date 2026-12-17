import { apiFetch, withQuery } from "../../lib/api";

export type SupportTicketStatus = "open" | "assigned" | "resolved";

export interface SupportTicket {
  id: string;
  category: string;
  description: string;
  page: string | null;
  status: SupportTicketStatus;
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

export interface SupportTicketFilters {
  limit?: number;
  cursor?: string;
}

export interface CreateSupportTicketInput {
  category: string;
  description: string;
  page?: string;
  idempotencyKey: string;
}

export function listSupportTickets(filters: SupportTicketFilters): Promise<SupportTicketList> {
  return apiFetch<SupportTicketList>(withQuery("/api/support", {
    limit: filters.limit ?? 10,
    cursor: filters.cursor,
  }));
}

export function createSupportTicket(input: CreateSupportTicketInput): Promise<SupportTicket> {
  return apiFetch<SupportTicket>("/api/support", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function resolveSupportTicket(id: string): Promise<SupportTicket> {
  return apiFetch<SupportTicket>(`/api/support/${encodeURIComponent(id)}/resolve`, {
    method: "POST",
    body: "{}",
  });
}
