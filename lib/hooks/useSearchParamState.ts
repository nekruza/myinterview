"use client";

import { usePathname, useSearchParams } from "next/navigation";

/**
 * A choice such as the selected tab, kept in the URL (`?tab=weekly`) so it
 * survives a refresh, works with shared links and is readable by the server.
 *
 * - Values arrive as strings, so anything not in `allowed` falls back.
 * - The fallback is left out of the URL to keep links short.
 * - Updates use `history.replaceState`, which Next.js syncs with
 *   `useSearchParams` without a server round trip or a new history entry —
 *   switching tabs should not fill the Back button.
 */
export function useSearchParamState<T extends string>(
  name: string,
  allowed: readonly T[],
  fallback: T
): [T, (next: T) => void] {
  const searchParams = useSearchParams();
  const pathname = usePathname();

  const raw = searchParams?.get(name) ?? null;
  const value = raw !== null && (allowed as readonly string[]).includes(raw) ? (raw as T) : fallback;

  function setValue(next: T) {
    const params = new URLSearchParams(searchParams?.toString());
    if (next === fallback) params.delete(name);
    else params.set(name, next);
    const query = params.toString();
    window.history.replaceState(null, "", query ? `${pathname}?${query}` : pathname);
  }

  return [value, setValue];
}
