import { createContext, useContext } from "react";
import { useQuery } from "@tanstack/react-query";
import type { DemoAccount, SessionUser } from "@contracts/api";
import { apiFetch } from "../../lib/api";

export interface LoginResponse {
  user: SessionUser;
  expiresAt: string | null;
  staffApprovalRequired?: boolean;
}

export interface SessionContextValue {
  user: SessionUser | null;
  isLoading: boolean;
  error: unknown;
  passwordLogin: (email: string, password: string) => Promise<LoginResponse>;
  verifyOtpLogin: (challengeId: string, code: string) => Promise<LoginResponse>;
  logout: () => Promise<void>;
}

export const SessionContext = createContext<SessionContextValue | null>(null);

export function useSession(): SessionContextValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useSession must be used inside SessionProvider");
  return value;
}

export function useDemoAccounts(enabled = true) {
  return useQuery({
    queryKey: ["auth", "demo-accounts"],
    enabled: enabled,
    staleTime: 60_000,
    retry: false,
    queryFn: () => apiFetch<{ demoMode: boolean; password: string; accounts: DemoAccount[] }>("/api/auth/demo-accounts"),
  });
}

export function homeForUser(user: SessionUser | null): string {
  if (!user) return "/login";
  if (user.role === "citizen") return user.householdId ? `/households/${user.householdId}` : "/about";
  if (user.role === "asha") return "/households";
  return "/dashboard";
}
