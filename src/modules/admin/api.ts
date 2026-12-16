import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, withQuery } from "../../lib/api";

export interface StaffRequestItem {
  id: string;
  requestedRole: string;
  reason: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  scope: {
    stateCode: string;
    districtCode: string | null;
    blockCode: string | null;
    gpCode: string | null;
    villageCode: string | null;
  };
  applicant: {
    id: string;
    fullName: string;
    email: string | null;
    phone: string | null;
    role: string;
    status: string;
    contactVerifiedAt: string | null;
    facilityId: string | null;
    schoolId: string | null;
  };
}

export function useStaffRequests(status: "pending" | "approved" | "rejected", enabled = true) {
  return useQuery({
    queryKey: ["staff-requests", status],
    enabled,
    queryFn: () => apiFetch<{ items: StaffRequestItem[]; nextCursor: string | null }>(withQuery("/api/staff-requests", { status, limit: 100 })),
  });
}

export interface StaffReviewInput {
  requestId: string;
  decision: "approved" | "rejected";
  reviewNote?: string;
  villageCodes?: string[];
  facilityId?: string;
  schoolId?: string;
}

export function useReviewStaffRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ requestId, ...input }: StaffReviewInput) => apiFetch(`/api/staff-requests/${requestId}/review`, {
      method: "POST",
      body: JSON.stringify(input),
    }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["staff-requests"] }),
        queryClient.invalidateQueries({ queryKey: ["auth"] }),
      ]);
    },
  });
}

export function useDemoReset() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiFetch<{ reset: boolean; restored: Record<string, number> }>("/api/admin/demo-reset", {
      method: "POST",
      body: JSON.stringify({ confirmation: "RESET_DEMO" }),
    }),
    onSuccess: async () => {
      await queryClient.invalidateQueries();
    },
  });
}

export function useFacilityOptions(districtCode?: string, enabled = true) {
  return useQuery({
    queryKey: ["options", "facilities", districtCode],
    enabled: enabled && Boolean(districtCode),
    queryFn: () => apiFetch<{ items: Array<{ id: string; nameEn: string; code: string; kind: string }> }>(withQuery("/api/options/facilities", { districtCode, limit: 100 })),
  });
}

export function useSchoolOptions(districtCode?: string, enabled = true) {
  return useQuery({
    queryKey: ["options", "schools", districtCode],
    enabled: enabled && Boolean(districtCode),
    queryFn: () => apiFetch<{ items: Array<{ id: string; nameEn: string; code: string }> }>(withQuery("/api/options/schools", { districtCode, limit: 100 })),
  });
}
