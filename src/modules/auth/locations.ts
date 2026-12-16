import { useQuery } from "@tanstack/react-query";
import type { LocationOption } from "@contracts/api";
import { apiFetch, withQuery } from "../../lib/api";

export function useLocationChildren(level: "district" | "block" | "gp" | "village", parentCode?: string, q = "") {
  return useQuery({
    queryKey: ["locations", level, parentCode ?? "21", q],
    enabled: level === "district" || Boolean(parentCode),
    placeholderData: (previous) => previous,
    queryFn: () => apiFetch<{ items: LocationOption[]; nextCursor: string | null }>(withQuery("/api/locations/children", {
      level,
      parentCode: level === "district" ? undefined : parentCode,
      q: q || undefined,
      limit: 50,
    })),
  });
}
