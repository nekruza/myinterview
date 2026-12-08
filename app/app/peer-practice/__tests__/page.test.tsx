/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import PeerPracticePage from "../page";
import { QUERY_KEYS } from "@/lib/queries/keys";
import type { PeerSession } from "@/lib/queries/peer-sessions";
import type { UserProfile } from "@/lib/types/profile";

let searchParams = new URLSearchParams();
jest.mock("next/navigation", () => ({
  usePathname: () => "/app/peer-practice",
  useSearchParams: () => searchParams,
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), refresh: jest.fn() }),
}));
jest.mock("sonner", () => ({ toast: { success: jest.fn(), error: jest.fn() } }));
jest.mock("@/lib/mixpanel", () => ({ track: jest.fn() }));

const HOST = { id: "host-1", full_name: "Hana Host", avatar_url: null };

function session(id: string, title: string, overrides: Partial<PeerSession> = {}): PeerSession {
  return {
    id,
    host_id: HOST.id,
    title,
    scheduled_at: "2030-01-01T10:00:00Z",
    duration_minutes: 45,
    meeting_link: "https://meet.google.com/abc",
    type: "peer",
    status: "open",
    notes: null,
    max_participants: 4,
    is_featured: false,
    created_at: "2029-12-01T10:00:00Z",
    developer_type: null,
    interview_type: null,
    host: HOST,
    participants: [],
    ...overrides,
  };
}

const SESSIONS = [
  session("s1", "STAR method drills"),
  session("s2", "System design jam"),
  session("w1", "Weekly group session", { is_featured: true }),
];

let queryClient: QueryClient;
let replaceState: jest.SpyInstance;

function renderPage() {
  render(
    <QueryClientProvider client={queryClient}>
      <PeerPracticePage />
    </QueryClientProvider>
  );
}

function cardFor(title: string) {
  // Walk up from the title to the card that holds its buttons.
  let node: HTMLElement | null = screen.getByText(title);
  while (node && !within(node).queryByRole("button", { name: /Request to Join|Sending/ })) {
    node = node.parentElement;
  }
  return node!;
}

beforeEach(() => {
  searchParams = new URLSearchParams();
  replaceState = jest.spyOn(window.history, "replaceState").mockImplementation(() => {});
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  global.fetch = jest.fn(() => new Promise(() => {})) as jest.Mock;
  queryClient.setQueryData(QUERY_KEYS.peerSessions, { sessions: SESSIONS, userId: "me" });
  queryClient.setQueryData(QUERY_KEYS.profile, {
    plan: "free",
    isAdmin: true,
    peer_sessions_joined: 0,
  } as Partial<UserProfile>);
});

afterEach(() => replaceState.mockRestore());

describe("Peer practice tabs", () => {
  it("opens on the tab named in the URL", () => {
    searchParams = new URLSearchParams("tab=weekly");
    renderPage();

    expect(screen.getByRole("button", { name: /Weekly Sessions/ }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.queryByText("STAR method drills")).toBeNull();
  });

  it("records the chosen tab in the URL", () => {
    renderPage();

    fireEvent.click(screen.getByRole("button", { name: /Weekly Sessions/ }));

    expect(replaceState).toHaveBeenCalledWith(null, "", "/app/peer-practice?tab=weekly");
  });
});

describe("Joining a session", () => {
  it("marks only the session whose join request is in flight", async () => {
    renderPage();

    fireEvent.click(within(cardFor("STAR method drills")).getByRole("button", { name: "Request to Join" }));

    await waitFor(() =>
      expect(within(cardFor("STAR method drills")).getByRole("button", { name: /Sending/ })).toBeTruthy()
    );
    expect(within(cardFor("System design jam")).getByRole("button", { name: "Request to Join" })).toBeTruthy();
  });
});

describe("Create session dialog", () => {
  function openDialog() {
    fireEvent.click(screen.getAllByRole("button", { name: /Create Session/ })[0]);
    return screen.getByRole("dialog");
  }

  function titleInput(dialog: HTMLElement) {
    return within(dialog).getByPlaceholderText(/Behavioral interview practice/) as HTMLInputElement;
  }

  it("keeps a draft when the dialog is closed without creating", async () => {
    renderPage();
    fireEvent.change(titleInput(openDialog()), { target: { value: "Mock loop" } });

    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    expect(titleInput(openDialog()).value).toBe("Mock loop");
  });

  it("starts blank again after a session is created", async () => {
    (global.fetch as jest.Mock).mockResolvedValue({ ok: true, json: () => Promise.resolve({}) });
    renderPage();
    const dialog = openDialog();
    fireEvent.change(titleInput(dialog), { target: { value: "Mock loop" } });
    fireEvent.change(within(dialog).getByPlaceholderText(/meet.google.com|zoom/i), {
      target: { value: "https://meet.google.com/xyz" },
    });
    for (const input of dialog.querySelectorAll<HTMLInputElement>('input[type="date"]')) {
      fireEvent.change(input, { target: { value: "2030-02-01" } });
    }
    for (const input of dialog.querySelectorAll<HTMLInputElement>('input[type="time"]')) {
      fireEvent.change(input, { target: { value: "10:00" } });
    }

    fireEvent.click(within(dialog).getByRole("button", { name: /Create Session/ }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

    expect(titleInput(openDialog()).value).toBe("");
  });
});
