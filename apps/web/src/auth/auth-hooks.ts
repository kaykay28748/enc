import { useQuery } from "@tanstack/react-query";
import { fetchAuthConfig, fetchCurrentUser } from "../lib/api";

export const authKeys = {
  me: ["auth", "me"] as const,
  config: ["auth", "config"] as const,
};

export function useCurrentUser() {
  return useQuery({
    queryKey: authKeys.me,
    queryFn: fetchCurrentUser,
    retry: false,
    staleTime: 30_000,
  });
}

export function useAuthConfig() {
  return useQuery({
    queryKey: authKeys.config,
    queryFn: fetchAuthConfig,
    retry: 1,
    staleTime: 60_000,
  });
}
