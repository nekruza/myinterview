import {
  PREFERENCE_FIELDS,
  PROFILE_FIELDS,
  applyEdits,
  formFromProfile,
  profileUpdateFromForm,
  resumeFileName,
  settingsEditsReducer,
} from "../settings-form";
import type { SettingsProfile } from "@/lib/queries/profile";

const PROFILE: SettingsProfile = {
  full_name: "Jane Doe",
  avatar_url: null,
  resume_url: null,
  experience_level: "senior",
  interview_timeline: "1month",
  target_companies: ["Stripe"],
  email_notifications: false,
  match_alerts: true,
  interview_style: "technical",
  interview_duration: "45",
  practice_partner: "ai",
  interview_language: "english",
  interview_platform: "zoom",
  feedback_preference: "detailed",
  wants_tips: true,
};

describe("formFromProfile", () => {
  it("maps the saved profile onto the form", () => {
    expect(formFromProfile(PROFILE)).toEqual({
      displayName: "Jane Doe",
      experienceLevel: "senior",
      timeline: "1month",
      targetCompanies: ["Stripe"],
      emailNotifs: false,
      matchAlerts: true,
      interviewStyle: "technical",
      interviewDuration: "45",
      practicePartner: "ai",
      interviewLanguage: "english",
      interviewPlatform: "zoom",
      feedbackPreference: "detailed",
      wantsTips: true,
    });
  });

  it("uses defaults before the profile has loaded", () => {
    expect(formFromProfile(undefined)).toMatchObject({
      displayName: "",
      experienceLevel: "mid",
      timeline: "3months",
      targetCompanies: [],
      emailNotifs: true,
      matchAlerts: true,
      wantsTips: null,
    });
  });

  it("follows a value that was cleared on the server", () => {
    const cleared = formFromProfile({ ...PROFILE, target_companies: null, interview_style: null });

    expect(cleared.targetCompanies).toEqual([]);
    expect(cleared.interviewStyle).toBe("");
  });
});

describe("settingsEditsReducer", () => {
  it("records an edit", () => {
    expect(settingsEditsReducer({}, { type: "edit", patch: { displayName: "Jo" } })).toEqual({
      displayName: "Jo",
    });
  });

  it("discards only the named section's edits", () => {
    const edits = { displayName: "Jo", interviewStyle: "case", emailNotifs: false };

    expect(settingsEditsReducer(edits, { type: "discard", fields: PREFERENCE_FIELDS })).toEqual({
      displayName: "Jo",
      emailNotifs: false,
    });
    expect(settingsEditsReducer(edits, { type: "discard", fields: PROFILE_FIELDS })).toEqual({
      interviewStyle: "case",
      emailNotifs: false,
    });
  });

  it("clears every edit once saved", () => {
    expect(settingsEditsReducer({ displayName: "Jo" }, { type: "saved" })).toEqual({});
  });

  it("does not mutate the previous state", () => {
    const edits = { displayName: "Jo" };
    settingsEditsReducer(edits, { type: "discard", fields: PROFILE_FIELDS });

    expect(edits).toEqual({ displayName: "Jo" });
  });
});

describe("applyEdits", () => {
  it("keeps an unsaved edit when the saved profile is refetched", () => {
    const edits = { displayName: "Typed but not saved" };
    const refetched = formFromProfile({ ...PROFILE, avatar_url: "https://cdn/new.png" });

    expect(applyEdits(refetched, edits).displayName).toBe("Typed but not saved");
  });

  it("shows fresh server data for fields the user has not touched", () => {
    const refetched = formFromProfile({ ...PROFILE, experience_level: "staff" });

    expect(applyEdits(refetched, { displayName: "Jo" }).experienceLevel).toBe("staff");
  });
});

describe("profileUpdateFromForm", () => {
  it("writes every editable column", () => {
    expect(profileUpdateFromForm(formFromProfile(PROFILE))).toEqual({
      full_name: "Jane Doe",
      experience_level: "senior",
      interview_timeline: "1month",
      target_companies: ["Stripe"],
      email_notifications: false,
      match_alerts: true,
      interview_style: "technical",
      interview_duration: "45",
      practice_partner: "ai",
      interview_language: "english",
      interview_platform: "zoom",
      feedback_preference: "detailed",
      wants_tips: true,
    });
  });
});

describe("resumeFileName", () => {
  it("takes the decoded last path segment", () => {
    expect(resumeFileName("https://x.supabase.co/resumes/u1/My%20CV.pdf")).toBe("My CV.pdf");
  });

  it("is null without a resume", () => {
    expect(resumeFileName(null)).toBeNull();
  });
});
