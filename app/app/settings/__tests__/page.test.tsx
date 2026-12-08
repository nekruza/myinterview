/**
 * @jest-environment jsdom
 */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import SettingsPage from "../page";
import { QUERY_KEYS } from "@/lib/queries/keys";
import { SessionUserProvider } from "@/lib/session-user";
import type { SettingsProfile } from "@/lib/queries/profile";

const replace = jest.fn();
let searchParams = new URLSearchParams();

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn(), replace, refresh: jest.fn() }),
  useSearchParams: () => searchParams,
}));

jest.mock("@/lib/conversion", () => ({ fireConversion: jest.fn() }));
jest.mock("sonner", () => ({ toast: { success: jest.fn(), error: jest.fn() } }));

const update = jest.fn();
jest.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    from: () => ({
      update: (payload: unknown) => {
        update(payload);
        return { eq: () => Promise.resolve({ error: null }) };
      },
    }),
    auth: { updateUser: jest.fn(() => Promise.resolve({ error: null })) },
    storage: { from: jest.fn() },
  }),
}));

const SAVED: SettingsProfile = {
  full_name: "Jane Doe",
  avatar_url: null,
  resume_url: null,
  experience_level: "senior",
  interview_timeline: "1month",
  target_companies: [],
  email_notifications: true,
  match_alerts: true,
  interview_style: null,
  interview_duration: null,
  practice_partner: null,
  interview_language: null,
  interview_platform: null,
  feedback_preference: null,
  wants_tips: null,
};

let queryClient: QueryClient;

function renderPage() {
  return render(
    <SessionUserProvider id="user-1" email="jane@example.com">
      <QueryClientProvider client={queryClient}>
        <SettingsPage />
      </QueryClientProvider>
    </SessionUserProvider>
  );
}

function nameInput() {
  return screen.getByPlaceholderText("Your name") as HTMLInputElement;
}

beforeEach(() => {
  searchParams = new URLSearchParams();
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  // Seeded queries only: a stray request would hang rather than hit a network.
  global.fetch = jest.fn(() => new Promise(() => {})) as jest.Mock;
  queryClient.setQueryData(QUERY_KEYS.settingsProfile, SAVED);
  queryClient.setQueryData(QUERY_KEYS.credits, { kind: "auth", remaining: 8, max: null });
});

describe("Settings profile editing", () => {
  it("keeps an unsaved name when the profile is refetched mid-edit", async () => {
    renderPage();
    fireEvent.click(screen.getByTitle("Edit profile"));
    fireEvent.change(nameInput(), { target: { value: "Jane Q. Public" } });

    // e.g. an avatar upload in the same session invalidates the profile
    act(() => {
      queryClient.setQueryData(QUERY_KEYS.settingsProfile, {
        ...SAVED,
        avatar_url: "https://cdn.example.com/new.png",
      });
    });

    await waitFor(() =>
      expect(screen.getAllByAltText("Profile photo").length).toBeGreaterThan(0)
    );
    expect(nameInput().value).toBe("Jane Q. Public");
  });

  it("restores the saved name on cancel", () => {
    renderPage();
    fireEvent.click(screen.getByTitle("Edit profile"));
    fireEvent.change(nameInput(), { target: { value: "Typo" } });

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(screen.getByRole("heading", { name: "Jane Doe" })).toBeTruthy();
  });

  it("saves the edited values with the rest of the profile", async () => {
    renderPage();
    fireEvent.click(screen.getByTitle("Edit profile"));
    fireEvent.change(nameInput(), { target: { value: "Jane Q. Public" } });

    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(update).toHaveBeenCalled());
    expect(update.mock.calls[0][0]).toMatchObject({
      full_name: "Jane Q. Public",
      experience_level: "senior",
      interview_timeline: "1month",
    });
  });
});

describe("Settings credits", () => {
  it("shows the balance from the shared credits query", () => {
    renderPage();

    expect(screen.getByText("8 sessions remaining")).toBeTruthy();
  });

  it("drops the purchase param straight away when the credit is confirmed", async () => {
    searchParams = new URLSearchParams("purchased=20");

    renderPage();

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/app/settings"));
  });
});
