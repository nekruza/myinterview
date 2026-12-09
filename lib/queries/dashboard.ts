import { useQuery } from "@tanstack/react-query";
import { QUERY_KEYS } from "./keys";
import type { DashboardSession } from "@/lib/dashboard-stats";

export interface DashboardData {
  displayName: string;
  sessions: DashboardSession[];
}

async function fetchDashboard(signal?: AbortSignal): Promise<DashboardData> {
  const res = await fetch("/api/dashboard", { signal });
  if (!res.ok) throw Object.assign(new Error("Failed to fetch dashboard"), { status: res.status });
  return res.json();
}

export function useDashboard() {
  return useQuery({
    queryKey: QUERY_KEYS.dashboard,
    queryFn: ({ signal }) => fetchDashboard(signal),
    // Cached data renders instantly on revisit and refreshes in the background
    // once it is a minute old. The streak and scores change as sessions run, so
    // this is shorter than the app-wide default. The credit balance is not part
    // of this payload: it lives in the shared credits query (./credits.ts).
    staleTime: 60 * 1000,
  });
}
