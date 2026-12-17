import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createSupportTicket,
  listSupportTickets,
  resolveSupportTicket,
  type CreateSupportTicketInput,
  type SupportTicketFilters,
} from "./api";

export function useSupportTickets(filters: SupportTicketFilters) {
  return useQuery({
    queryKey: ["support", "tickets", filters],
    placeholderData: (previous) => previous,
    queryFn: () => listSupportTickets(filters),
  });
}

export function useCreateSupportTicket() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateSupportTicketInput) => createSupportTicket(input),
    onSuccess: (result) => {
      if (!("queued" in result)) return queryClient.invalidateQueries({ queryKey: ["support", "tickets"] });
      return undefined;
    },
  });
}

export function useResolveSupportTicket() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: resolveSupportTicket,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["support", "tickets"] }),
  });
}
