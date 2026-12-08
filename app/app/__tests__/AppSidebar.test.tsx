/**
 * @jest-environment jsdom
 */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import { AppSidebar } from "../AppSidebar";
import { QUERY_KEYS } from "@/lib/queries/keys";
import type { Credits } from "@/lib/queries/credits";
import type { UserProfile } from "@/lib/types/profile";

jest.mock("next/navigation", () => ({
  usePathname: () => "/app/dashboard",
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), refresh: jest.fn() }),
}));

jest.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ from: () => ({ insert: jest.fn().mockResolvedValue({ error: null }) }) }),
}));

const SERVER_AVATAR = "https://cdn.example.com/server.png";
const UPLOADED_AVATAR = "https://cdn.example.com/uploaded.png";

let queryClient: QueryClient;

function seed(key: readonly unknown[], data: unknown) {
  queryClient.setQueryData(key, data);
}

function profile(overrides: Partial<UserProfile> = {}) {
  return { avatar_url: SERVER_AVATAR, ...overrides } as UserProfile;
}

function renderSidebar(initialAvatarUrl: string | null = SERVER_AVATAR) {
  return render(
    <QueryClientProvider client={queryClient}>
      <AppSidebar userEmail="jane@example.com" initialAvatarUrl={initialAvatarUrl} />
    </QueryClientProvider>
  );
}

function avatarSources() {
  return screen
    .queryAllByAltText("Profile")
    .map((img) => decodeURIComponent(img.getAttribute("src") ?? ""));
}

beforeEach(() => {
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  // Every query this component reads is seeded; a real request is a bug.
  global.fetch = jest.fn(() => new Promise(() => {})) as jest.Mock;
  seed(QUERY_KEYS.notifications, []);
  seed(QUERY_KEYS.credits, { kind: "auth", remaining: 20, max: null } satisfies Credits);
});

describe("AppSidebar avatar", () => {
  it("shows the server-rendered avatar before the profile has loaded", () => {
    renderSidebar();

    expect(avatarSources().every((src) => src.includes(SERVER_AVATAR))).toBe(true);
    expect(avatarSources().length).toBeGreaterThan(0);
  });

  it("follows the profile cache once it changes, e.g. after an upload in settings", async () => {
    seed(QUERY_KEYS.profile, profile());
    renderSidebar();

    act(() => seed(QUERY_KEYS.profile, profile({ avatar_url: UPLOADED_AVATAR })));

    await waitFor(() => {
      expect(avatarSources().length).toBeGreaterThan(0);
      expect(avatarSources().every((src) => src.includes(UPLOADED_AVATAR))).toBe(true);
    });
  });

  it("falls back to initials when the avatar was removed", () => {
    seed(QUERY_KEYS.profile, profile({ avatar_url: null }));
    renderSidebar();

    expect(avatarSources()).toHaveLength(0);
    expect(screen.getAllByText("JA").length).toBeGreaterThan(0);
  });
});

describe("AppSidebar credit badge", () => {
  it("stays hidden until the balance has loaded", () => {
    queryClient.removeQueries({ queryKey: QUERY_KEYS.credits });
    renderSidebar();

    expect(screen.queryByText(/sessions? remaining/)).toBeNull();
  });

  it("appears once the balance runs low", () => {
    seed(QUERY_KEYS.credits, { kind: "auth", remaining: 3, max: null } satisfies Credits);
    renderSidebar();

    expect(screen.getAllByText("3").length).toBeGreaterThan(0);
  });
});

describe("AppSidebar feedback", () => {
  it("opens a blank form every time, without the last draft", () => {
    renderSidebar();
    const [openFeedback] = screen.getAllByRole("button", { name: /feedback/i });

    fireEvent.click(openFeedback);
    fireEvent.change(screen.getByLabelText("Message"), { target: { value: "half-written" } });
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    fireEvent.click(openFeedback);

    expect((screen.getByLabelText("Message") as HTMLTextAreaElement).value).toBe("");
  });
});
