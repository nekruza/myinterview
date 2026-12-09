/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import AdminPage from "../page";

let searchParams = new URLSearchParams();
jest.mock("next/navigation", () => ({
  usePathname: () => "/admin",
  useSearchParams: () => searchParams,
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), refresh: jest.fn() }),
}));

const APPLICATION = {
  id: "app-1",
  name: "Ada Lovelace",
  email: "ada@example.com",
  role: "Engineer",
  linkedin_url: "https://linkedin.com/in/ada",
  cover_letter: "Hello",
  resume_url: null,
  created_at: "2026-12-01T10:00:00Z",
  status: "new",
};

let waitlist: Array<{ id: string; email: string; created_at: string }>;
let applications: Array<typeof APPLICATION>;
let fetchMock: jest.Mock;

function respond(body: unknown, ok = true) {
  return Promise.resolve({ ok, status: ok ? 200 : 500, json: () => Promise.resolve(body) });
}

let queryClient: QueryClient;
let replaceState: jest.SpyInstance;

function renderPage() {
  render(
    <QueryClientProvider client={queryClient}>
      <AdminPage />
    </QueryClientProvider>
  );
}

beforeEach(() => {
  searchParams = new URLSearchParams();
  waitlist = [{ id: "w-1", email: "first@example.com", created_at: "2026-12-01T10:00:00Z" }];
  applications = [APPLICATION];
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  replaceState = jest.spyOn(window.history, "replaceState").mockImplementation(() => {});
  jest.spyOn(window, "confirm").mockReturnValue(true);
  fetchMock = jest.fn((url: string, init?: RequestInit) => {
    if (url === "/api/admin/waitlist") return respond({ data: waitlist });
    if (url === "/api/admin/applications") return respond({ data: applications });
    if (url === "/api/admin/waitlist/w-1" && init?.method === "DELETE") {
      waitlist = [];
      return respond({ success: true });
    }
    if (url === "/api/admin/applications/app-1" && init?.method === "PATCH") {
      applications = [{ ...APPLICATION, status: JSON.parse(String(init.body)).status }];
      return respond({ success: true });
    }
    return respond({ error: "unexpected" }, false);
  });
  global.fetch = fetchMock as unknown as typeof fetch;
});

afterEach(() => jest.restoreAllMocks());

describe("Admin dashboard", () => {
  it("loads both lists for the stats row", async () => {
    renderPage();

    await screen.findByText("first@example.com");
    expect(fetchMock).toHaveBeenCalledWith("/api/admin/applications", expect.objectContaining({ signal: expect.any(AbortSignal) }));
  });

  it("removes a deleted waitlist entry once the server confirms", async () => {
    renderPage();
    await screen.findByText("first@example.com");

    fireEvent.click(screen.getByRole("button", { name: /delete/i }));

    await waitFor(() => expect(screen.queryByText("first@example.com")).toBeNull());
    expect(screen.getByText("No waitlist entries yet.")).toBeTruthy();
  });

  it("opens on the tab named in the URL and records tab changes there", async () => {
    searchParams = new URLSearchParams("tab=applications");
    renderPage();

    await screen.findByText("Ada Lovelace");
    fireEvent.click(screen.getByRole("button", { name: "Waitlist" }));

    expect(replaceState).toHaveBeenCalledWith(null, "", "/admin");
  });

  it("shows the next status after cycling it", async () => {
    searchParams = new URLSearchParams("tab=applications");
    renderPage();
    await screen.findByText("Ada Lovelace");

    fireEvent.click(screen.getByRole("button", { name: "new" }));

    await screen.findByRole("button", { name: "reviewed" });
  });
});
