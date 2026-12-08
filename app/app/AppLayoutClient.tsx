"use client";

import { useEffect } from "react";
import { QueryProvider } from "@/components/QueryProvider";
import { SessionUserProvider } from "@/lib/session-user";
import { AppSidebar } from "./AppSidebar";
import { Toaster } from "@/components/ui/sonner";
import { identify } from "@/lib/mixpanel";

interface AppLayoutClientProps {
  children: React.ReactNode;
  userId: string | null;
  userEmail: string | null;
  avatarUrl: string | null;
}

export function AppLayoutClient({ children, userId, userEmail, avatarUrl }: AppLayoutClientProps) {
  const isAuthed = !!userEmail;

  useEffect(() => {
    if (userId && userEmail) {
      identify(userId, userEmail);
    }
  }, [userId, userEmail]);

  return (
    <SessionUserProvider id={userId} email={userEmail}>
      <QueryProvider>
        {isAuthed && <AppSidebar userEmail={userEmail} initialAvatarUrl={avatarUrl} />}
        <main className="relative z-10 flex-1 overflow-y-auto">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8 pb-24 md:pb-8">{children}</div>
        </main>
        <Toaster position="top-right" />
        {/* Hidden audio element for Inworld Realtime agent voice playback */}
        <audio id="inworld-agent-audio" autoPlay playsInline style={{ display: "none" }} />
      </QueryProvider>
    </SessionUserProvider>
  );
}
