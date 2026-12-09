import { useQuery, type QueryClient } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";
import { QUERY_KEYS } from "./keys";
import { useSessionUser } from "@/lib/session-user";
import type { UserProfile } from "@/lib/types/profile";

// ── General profile (used by AppSidebar and peer-practice) ───────────────────

async function fetchProfile(signal?: AbortSignal): Promise<UserProfile> {
  const res = await fetch("/api/profile", { signal });
  if (!res.ok) throw Object.assign(new Error("Failed to fetch profile"), { status: res.status });
  return res.json();
}

export function useProfile() {
  return useQuery({
    queryKey: QUERY_KEYS.profile,
    queryFn: ({ signal }) => fetchProfile(signal),
  });
}

// ── Settings profile (extended fields not in /api/profile) ───────────────────

export interface SettingsProfile {
  full_name: string | null;
  avatar_url: string | null;
  resume_url: string | null;
  experience_level: string | null;
  interview_timeline: string | null;
  target_companies: string[] | null;
  email_notifications: boolean | null;
  match_alerts: boolean | null;
  interview_style: string | null;
  interview_duration: string | null;
  practice_partner: string | null;
  interview_language: string | null;
  interview_platform: string | null;
  feedback_preference: string | null;
  wants_tips: boolean | null;
}

async function fetchSettingsProfile(
  userId: string | null,
  signal: AbortSignal
): Promise<SettingsProfile | null> {
  if (!userId) return null;
  const supabase = createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select(
      "full_name, avatar_url, resume_url, experience_level, interview_timeline, target_companies, email_notifications, match_alerts, interview_style, interview_duration, practice_partner, interview_language, interview_platform, feedback_preference, wants_tips"
    )
    .eq("id", userId)
    .abortSignal(signal)
    .single();
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  return data ?? null;
}

export function useSettingsProfile() {
  // The layout already resolved the user on the server; asking the auth server
  // again on every fetch would be a wasted round trip.
  const userId = useSessionUser()?.id ?? null;
  return useQuery({
    queryKey: QUERY_KEYS.settingsProfile,
    queryFn: ({ signal }) => fetchSettingsProfile(userId, signal),
  });
}

// ── Practice profile (what the practice setup screen needs) ──────────────────

export interface PracticeProfile {
  resume_url: string | null;
  resume_text: string | null;
  experience_level: string | null;
  interview_style: string | null;
  target_role: string | null;
}

async function fetchPracticeProfile(
  userId: string | null,
  signal: AbortSignal
): Promise<PracticeProfile | null> {
  // Anonymous visitors can practise too; they simply have no saved profile.
  if (!userId) return null;
  const { data, error } = await createClient()
    .from("profiles")
    .select("resume_url, resume_text, experience_level, interview_style, target_role")
    .eq("id", userId)
    .abortSignal(signal)
    .single();
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  return data ?? null;
}

export function usePracticeProfile() {
  const userId = useSessionUser()?.id ?? null;
  return useQuery({
    queryKey: QUERY_KEYS.practiceProfile,
    queryFn: ({ signal }) => fetchPracticeProfile(userId, signal),
  });
}

// ── Invalidation ─────────────────────────────────────────────────────────────

/**
 * The profile row is cached under three keys, one per screen that reads it.
 * Anything that writes to the row refreshes all three, so no screen keeps an
 * old copy (e.g. a resume uploaded in settings shows up on the practice page).
 */
export function invalidateProfileQueries(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.profile }),
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.settingsProfile }),
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.practiceProfile }),
  ]);
}
