export const QUERY_KEYS = {
  adminApplications: ["admin", "applications"] as const,
  adminWaitlist: ["admin", "waitlist"] as const,
  credits: ["credits"] as const,
  dashboard: ["dashboard"] as const,
  profile: ["profile"] as const,
  settingsProfile: ["settings-profile"] as const,
  practiceProfile: ["practice-profile"] as const,
  notifications: ["notifications"] as const,
  peerSessions: ["peer-sessions"] as const,
  peerSession: (id: string) => ["peer-sessions", id] as const,
  subscription: ["subscription"] as const,
} as const;
