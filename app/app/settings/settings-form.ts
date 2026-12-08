import type { SettingsProfile } from "@/lib/queries/profile";

/**
 * Settings form state.
 *
 * The saved profile lives in the React Query cache. The only thing this page
 * stores itself is what the user has changed and not yet saved. The values on
 * screen are calculated each render as `saved profile + unsaved edits`, so:
 *
 * - a refetch (after an avatar upload, a window refocus…) never overwrites a
 *   field the user is typing in, and untouched fields always show fresh data;
 * - "Cancel" just drops the edits for that section;
 * - there is no effect copying server data into state.
 */
export interface SettingsForm {
  displayName: string;
  experienceLevel: string;
  timeline: string;
  targetCompanies: string[];
  emailNotifs: boolean;
  matchAlerts: boolean;
  interviewStyle: string;
  interviewDuration: string;
  practicePartner: string;
  interviewLanguage: string;
  interviewPlatform: string;
  feedbackPreference: string;
  wantsTips: boolean | null;
}

export type SettingsField = keyof SettingsForm;

/** Fields edited in the profile card's edit mode. */
export const PROFILE_FIELDS = ["displayName"] as const satisfies readonly SettingsField[];

/** Fields edited in the interview preferences card's edit mode. */
export const PREFERENCE_FIELDS = [
  "experienceLevel",
  "timeline",
  "targetCompanies",
  "interviewStyle",
  "interviewDuration",
  "practicePartner",
  "interviewLanguage",
  "interviewPlatform",
  "feedbackPreference",
  "wantsTips",
] as const satisfies readonly SettingsField[];

/** The saved profile as form values, with defaults for anything unset. */
export function formFromProfile(profile: SettingsProfile | null | undefined): SettingsForm {
  return {
    displayName: profile?.full_name || "",
    experienceLevel: profile?.experience_level || "mid",
    timeline: profile?.interview_timeline || "3months",
    targetCompanies: profile?.target_companies ?? [],
    emailNotifs: profile?.email_notifications ?? true,
    matchAlerts: profile?.match_alerts ?? true,
    interviewStyle: profile?.interview_style || "",
    interviewDuration: profile?.interview_duration || "",
    practicePartner: profile?.practice_partner || "",
    interviewLanguage: profile?.interview_language || "",
    interviewPlatform: profile?.interview_platform || "",
    feedbackPreference: profile?.feedback_preference || "",
    wantsTips: profile?.wants_tips ?? null,
  };
}

/** Unsaved changes, keyed by field. A field that is absent shows the saved value. */
export type SettingsEdits = Partial<SettingsForm>;

export type SettingsEditsAction =
  | { type: "edit"; patch: SettingsEdits }
  | { type: "discard"; fields: readonly SettingsField[] }
  | { type: "saved" };

export function settingsEditsReducer(
  edits: SettingsEdits,
  action: SettingsEditsAction
): SettingsEdits {
  switch (action.type) {
    case "edit":
      return { ...edits, ...action.patch };
    case "discard": {
      const next = { ...edits };
      for (const field of action.fields) delete next[field];
      return next;
    }
    case "saved":
      return {};
  }
}

/** What the form shows: the saved profile with the user's edits on top. */
export function applyEdits(saved: SettingsForm, edits: SettingsEdits): SettingsForm {
  return { ...saved, ...edits };
}

/** The `profiles` columns written when the form is saved. */
export function profileUpdateFromForm(form: SettingsForm) {
  return {
    full_name: form.displayName,
    experience_level: form.experienceLevel,
    interview_timeline: form.timeline,
    target_companies: form.targetCompanies,
    email_notifications: form.emailNotifs,
    match_alerts: form.matchAlerts,
    interview_style: form.interviewStyle,
    interview_duration: form.interviewDuration,
    practice_partner: form.practicePartner,
    interview_language: form.interviewLanguage,
    interview_platform: form.interviewPlatform,
    feedback_preference: form.feedbackPreference,
    wants_tips: form.wantsTips,
  };
}

/** The resume's file name, taken from the last segment of its storage URL. */
export function resumeFileName(resumeUrl: string | null | undefined): string | null {
  if (!resumeUrl) return null;
  const parts = resumeUrl.split("/");
  return decodeURIComponent(parts[parts.length - 1]);
}
