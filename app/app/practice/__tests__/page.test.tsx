/**
 * @jest-environment jsdom
 */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import PracticePage from "../page";
import { QUERY_KEYS } from "@/lib/queries/keys";
import { SessionUserProvider } from "@/lib/session-user";
import type { PracticeProfile } from "@/lib/queries/profile";

let searchParams = new URLSearchParams();
jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), refresh: jest.fn() }),
  useSearchParams: () => searchParams,
}));
jest.mock("@/lib/mixpanel", () => ({ track: jest.fn() }));
jest.mock("sonner", () => ({ toast: { success: jest.fn(), error: jest.fn() } }));
// The live interview needs media devices; these tests stay on the setup screen.
jest.mock("@/components/practice/VoiceCallView", () => ({ VoiceCallView: () => null }));

// The practice profile read resolves only when a test says so.
let resolveProfile: (profile: PracticeProfile) => void;
jest.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          abortSignal: () => ({
            single: () =>
              new Promise((resolve) => {
                resolveProfile = (data) => resolve({ data, error: null });
              }),
          }),
        }),
      }),
    }),
  }),
}));

const PROFILE: PracticeProfile = {
  resume_url: null,
  resume_text: null,
  experience_level: "senior",
  interview_style: "technical",
  target_role: "Product Manager",
};

let queryClient: QueryClient;

function renderPage() {
  render(
    <SessionUserProvider id="user-1" email="jane@example.com">
      <QueryClientProvider client={queryClient}>
        <PracticePage />
      </QueryClientProvider>
    </SessionUserProvider>
  );
}

function interviewerButton(name: string) {
  return screen.getByRole("button", { name: new RegExp(`^${name}`) });
}

function roleInput() {
  return screen.getByPlaceholderText(/Software Engineer/) as HTMLInputElement;
}

beforeEach(() => {
  searchParams = new URLSearchParams();
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  global.fetch = jest.fn(() => new Promise(() => {})) as jest.Mock;
  queryClient.setQueryData(QUERY_KEYS.credits, { kind: "auth", remaining: 10, max: null });
});

describe("Practice setup defaults", () => {
  it("fills the choices from the saved profile once it loads", async () => {
    renderPage();

    act(() => resolveProfile(PROFILE));

    await waitFor(() => expect(roleInput().value).toBe("Product Manager"));
    // interview_style "technical" → the technical interviewer
    expect(interviewerButton("Jake").getAttribute("aria-pressed")).toBe("true");
  });

  it("keeps the user's pick when the profile arrives afterwards", async () => {
    renderPage();

    fireEvent.click(interviewerButton("Luna"));
    fireEvent.change(roleInput(), { target: { value: "Data Scientist" } });
    act(() => resolveProfile(PROFILE));

    await waitFor(() => expect(screen.getByText("Your Resume")).toBeTruthy());
    expect(interviewerButton("Luna").getAttribute("aria-pressed")).toBe("true");
    expect(roleInput().value).toBe("Data Scientist");
  });

  it("prefers a ?interviewer= link over the saved style", async () => {
    searchParams = new URLSearchParams("interviewer=luna");
    renderPage();

    act(() => resolveProfile(PROFILE));

    await waitFor(() => expect(roleInput().value).toBe("Product Manager"));
    expect(interviewerButton("Luna").getAttribute("aria-pressed")).toBe("true");
  });
});
