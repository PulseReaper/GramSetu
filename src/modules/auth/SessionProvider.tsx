import type { ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { SessionResponse } from "@contracts/api";
import { apiFetch, ApiError } from "../../lib/api";
import { SessionContext, type LoginResponse } from "./session";

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const session = useQuery({
    queryKey: ["auth", "me"],
    retry: false,
    staleTime: 30_000,
    queryFn: async () => {
      try {
        return await apiFetch<SessionResponse>("/api/auth/me");
      } catch (error) {
        if (error instanceof ApiError && error.status === 401) return null;
        throw error;
      }
    },
  });

  const invalidateSession = async () => {
    await queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
  };
  const passwordMutation = useMutation({
    mutationFn: ({ email, password }: { email: string; password: string }) => apiFetch<LoginResponse>("/api/auth/password-login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
    onSuccess: invalidateSession,
  });
  const otpMutation = useMutation({
    mutationFn: ({ challengeId, code }: { challengeId: string; code: string }) => apiFetch<LoginResponse>("/api/auth/otp/verify", {
      method: "POST",
      body: JSON.stringify({ challengeId, code }),
    }),
    onSuccess: invalidateSession,
  });
  const logoutMutation = useMutation({
    mutationFn: () => apiFetch<{ loggedOut: boolean }>("/api/auth/logout", { method: "POST", body: "{}" }),
    onSuccess: () => {
      queryClient.clear();
      queryClient.setQueryData(["auth", "me"], null);
    },
  });

  return (
    <SessionContext.Provider value={{
      user: session.data?.user ?? null,
      isLoading: session.isLoading,
      error: session.error,
      passwordLogin: async (email, password) => passwordMutation.mutateAsync({ email, password }),
      verifyOtpLogin: async (challengeId, code) => otpMutation.mutateAsync({ challengeId, code }),
      logout: async () => { await logoutMutation.mutateAsync(); },
    }}>
      {children}
    </SessionContext.Provider>
  );
}
