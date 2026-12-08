import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Raw figures behind the dashboard. Streak, weekly activity and scores are
 * derived in the browser (lib/dashboard-stats.ts) so they follow the user's
 * timezone; this route only returns what the database holds. The credit
 * balance is served by GET /api/sessions/usage, the app's single source for it.
 */
export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data: sessions } = await supabase
    .from("interview_sessions")
    .select("id, status, started_at, completed_at, score")
    .eq("user_id", user.id)
    .eq("type", "ai")
    .order("started_at", { ascending: false })
    .limit(50);

  const displayName =
    user.user_metadata?.full_name ?? user.email?.split("@")[0] ?? "there";

  return NextResponse.json({
    displayName,
    sessions: sessions ?? [],
  });
}
