import { useQuery } from "@tanstack/react-query";
import type { DashboardResponse } from "@contracts/api";
import { apiFetch, withQuery } from "../../lib/api";

export interface DashboardScopeInput {
  level?: "state" | "district" | "block" | "gp" | "village";
  code?: string;
  limit?: number;
  cursor?: string;
}

export function useDashboard(input: DashboardScopeInput = {}) {
  return useQuery({
    queryKey: ["dashboard", input],
    placeholderData: (previous) => previous,
    refetchInterval: 10_000,
    queryFn: () => apiFetch<DashboardResponse>(withQuery("/api/dashboard", {
      level: input.level,
      code: input.code,
      limit: input.limit ?? 50,
      cursor: input.cursor,
    })),
  });
}
