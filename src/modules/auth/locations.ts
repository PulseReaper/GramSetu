import { useQuery } from "@tanstack/react-query";
import type { LocationOption } from "@contracts/api";
import { apiFetch, withQuery } from "../../lib/api";

export type LocationLevel = "district" | "block" | "gp" | "village";

export interface LocationSelection {
  districtCode?: string;
  blockCode?: string;
  gpCode?: string;
  villageCode?: string;
}

export interface LocationQueryStatus {
  loading: boolean;
  unavailable: boolean;
}

const levels: readonly LocationLevel[] = ["district", "block", "gp", "village"];

export function getVisibleLocationLevels(value: LocationSelection, deepestLevel: LocationLevel = "village"): LocationLevel[] {
  const requestedLevels = levels.slice(0, levels.indexOf(deepestLevel) + 1);
  const firstIncompleteIndex = requestedLevels.findIndex((level) => !value[`${level}Code` as keyof LocationSelection]);
  return requestedLevels.slice(0, firstIncompleteIndex === -1 ? requestedLevels.length : firstIncompleteIndex + 1);
}

export function useLocationChildren(level: LocationLevel, parentCode?: string, q = "") {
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
