import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { TelemedicineCaseDto, TelemedicineCaseListResponse } from "@contracts/api";
import { ApiError, apiFetch, withQuery } from "../../lib/api";
import { apiFetchWithOfflineQueue } from "../../lib/offline-queue";

export interface TelemedicineCaseFilters {
  limit?: number;
  cursor?: string;
}

export interface CreateTelemedicineCaseInput {
  householdId: string;
  memberId: string;
  chiefComplaint: string;
  vitals: string;
  callbackRequested: boolean;
  idempotencyKey: string;
}

export interface ReplyTelemedicineCaseInput {
  caseId: string;
  body: string;
  idempotencyKey: string;
}

function noRetryOnClientFailure(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiError && [400, 401, 403, 404, 409].includes(error.status)) return false;
  return failureCount < 2;
}

export function useTelemedicineCases(filters: TelemedicineCaseFilters) {
  return useQuery({
    queryKey: ["telemedicine", "cases", filters],
    placeholderData: (previous) => previous,
    refetchInterval: 10_000,
    retry: noRetryOnClientFailure,
    queryFn: () => apiFetch<TelemedicineCaseListResponse>(withQuery("/api/telemedicine", {
      limit: filters.limit ?? 20,
      cursor: filters.cursor,
    })),
  });
}

export function useCreateTelemedicineCase() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateTelemedicineCaseInput) => apiFetchWithOfflineQueue<TelemedicineCaseDto>(
      "/api/telemedicine",
      "POST",
      { ...input },
    ),
    onSuccess: async (result) => {
      if ("queued" in result) return;
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["telemedicine"] }),
        queryClient.invalidateQueries({ queryKey: ["households"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
      ]);
    },
  });
}

export function useReplyTelemedicineCase() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ caseId, body, idempotencyKey }: ReplyTelemedicineCaseInput) => apiFetch<TelemedicineCaseDto>(
      `/api/telemedicine/${encodeURIComponent(caseId)}/replies`,
      { method: "POST", body: JSON.stringify({ body, idempotencyKey }) },
    ),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["telemedicine"] }),
        queryClient.invalidateQueries({ queryKey: ["households"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
      ]);
    },
  });
}
