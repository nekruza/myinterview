"use client";

import { createContext, useContext, useMemo } from "react";

/**
 * The signed-in user, as resolved on the server by app/app/layout.tsx.
 *
 * It is app-wide and changes only on sign-in or sign-out (both full
 * navigations), which is what context is for. Reading it here replaces the
 * client-side `supabase.auth.getUser()` calls that each cost a round trip to
 * the auth server.
 */
export interface SessionUser {
  id: string;
  email: string | null;
}

const SessionUserContext = createContext<SessionUser | null>(null);

export function SessionUserProvider({
  id,
  email,
  children,
}: {
  id: string | null;
  email: string | null;
  children: React.ReactNode;
}) {
  // Keyed on the primitives so readers only re-render when the user changes,
  // not on every render of the layout.
  const value = useMemo(() => (id ? { id, email } : null), [id, email]);
  return <SessionUserContext value={value}>{children}</SessionUserContext>;
}

/** The signed-in user, or null for an anonymous visitor (e.g. /app/practice). */
export function useSessionUser(): SessionUser | null {
  return useContext(SessionUserContext);
}
