import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { claimIpamSession, getIpamStatus } from "@/lib/ipam.functions";

export function useIpamAccess() {
  const claim = useServerFn(claimIpamSession);
  const status = useServerFn(getIpamStatus);
  const activation = useQuery({ queryKey: ["ipam", "claim"], queryFn: () => claim(), retry: false, staleTime: Infinity });
  const access = useQuery({ queryKey: ["ipam", "status"], queryFn: () => status(), enabled: activation.isSuccess,
    retry: false, refetchInterval: 10000, refetchOnWindowFocus: true });
  return { ...access, error: activation.error ?? access.error };
}