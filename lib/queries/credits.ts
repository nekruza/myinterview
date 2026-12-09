import { useQuery } from "@tanstack/react-query";
import { QUERY_KEYS } from "./keys";

/**
 * The user's session balance. This is the one place the app reads credits from:
 * the sidebar badge, the dashboard banner, settings and the practice page all
 * share this cache entry, so a single invalidation updates every one of them.
 *
 * Signed-in users get their paid balance; anonymous visitors get what is left
 * of the free trial (`max` is the trial size, `null` for signed-in users).
 */
export interface Credits {
  kind: "auth" | "anon";
  remaining: number;
  max: number | null;
}

export async function fetchCredits({ signal }: { signal?: AbortSignal } = {}): Promise<Credits> {
  const res = await fetch("/api/sessions/usage", { cache: "no-store", signal });
  if (!res.ok) throw Object.assign(new Error("Failed to fetch credits"), { status: res.status });
  return res.json();
}

export function useCredits() {
  return useQuery({
    queryKey: QUERY_KEYS.credits,
    queryFn: fetchCredits,
    // Credits change when a session starts or a purchase lands; both paths
    // invalidate this key. The short stale time covers out-of-band changes
    // such as a Stripe webhook.
    staleTime: 60 * 1000,
  });
}
