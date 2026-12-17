import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { HouseholdDetailResponse, HouseholdListResponse } from "@contracts/api";
import { ApiError, apiFetch, withQuery } from "../../lib/api";

export interface HouseholdFilters {
  q?: string;
  villageCode?: string;
  risk?: string;
  limit?: number;
  cursor?: string;
}

export function useHouseholds(filters: HouseholdFilters, enabled = true) {
  return useQuery({
    queryKey: ["households", filters],
    enabled,
    placeholderData: (previous) => previous,
    queryFn: () => apiFetch<HouseholdListResponse>(withQuery("/api/households", {
      q: filters.q,
      villageCode: filters.villageCode,
      risk: filters.risk,
      limit: filters.limit ?? 10,
      cursor: filters.cursor,
    })),
  });
}

export function useHousehold(householdId?: string) {
  return useQuery({
    queryKey: ["households", "detail", householdId],
    enabled: Boolean(householdId),
    refetchInterval: 10_000,
    retry: (failureCount, error) => {
      if (error instanceof ApiError && [401, 403, 404].includes(error.status)) return false;
      return failureCount < 2;
    },
    queryFn: () => apiFetch<HouseholdDetailResponse>(`/api/households/${householdId}`),
  });
}

export function useWaterSourceOptions(villageCode?: string) {
  return useQuery({
    queryKey: ["households", "water-options", villageCode],
    enabled: Boolean(villageCode),
    queryFn: () => apiFetch<{
      items: Array<{ id: string; name: string; kind: string; status: string }>;
      nextCursor: string | null;
    }>(`/api/households/water-options/${villageCode}?limit=100`),
  });
}

export interface CreateHouseholdForm {
  headName: string;
  phone: string;
  preferredLanguage: "or" | "en" | "hi";
  villageCode: string;
  waterSourceId?: string;
  dateOfBirth: string;
  sex: "female" | "male" | "other";
  skills: string[];
  consentAccepted: true;
}

export function useCreateHousehold() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateHouseholdForm) => apiFetch<HouseholdDetailResponse>("/api/households", {
      method: "POST",
      body: JSON.stringify(input),
    }),
    onSuccess: async (created) => {
      queryClient.setQueryData(["households", "detail", created.household.id], created);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["households"] }),
        queryClient.invalidateQueries({ queryKey: ["dashboard"] }),
      ]);
    },
  });
}
