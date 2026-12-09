/**
 * @jest-environment jsdom
 */
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import { useCredits, type Credits } from "../credits";
import { QUERY_KEYS } from "../keys";

const AUTH_CREDITS: Credits = { kind: "auth", remaining: 4, max: null };

let queryClient: QueryClient;

function wrapper({ children }: { children: React.ReactNode }) {
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}

function respondWith(body: unknown, status = 200) {
  (global.fetch as jest.Mock).mockResolvedValueOnce({
    ok: status < 400,
    status,
    json: () => Promise.resolve(body),
  });
}

beforeEach(() => {
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  global.fetch = jest.fn();
});

describe("useCredits", () => {
  it("reads the balance from /api/sessions/usage without the HTTP cache", async () => {
    respondWith(AUTH_CREDITS);

    const { result } = renderHook(() => useCredits(), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(AUTH_CREDITS);
    expect(global.fetch).toHaveBeenCalledWith(
      "/api/sessions/usage",
      expect.objectContaining({ cache: "no-store" })
    );
  });

  it("surfaces the HTTP status when the request fails", async () => {
    respondWith({ error: "boom" }, 500);

    const { result } = renderHook(() => useCredits(), { wrapper });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect((result.current.error as Error & { status?: number }).status).toBe(500);
  });

  it("shares one request between every reader of the balance", async () => {
    respondWith(AUTH_CREDITS);

    const { result: sidebar } = renderHook(() => useCredits(), { wrapper });
    const { result: page } = renderHook(() => useCredits(), { wrapper });

    await waitFor(() => expect(sidebar.current.isSuccess).toBe(true));
    await waitFor(() => expect(page.current.isSuccess).toBe(true));
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it("refetches for every reader after the credits key is invalidated", async () => {
    respondWith(AUTH_CREDITS);
    const { result } = renderHook(() => useCredits(), { wrapper });
    await waitFor(() => expect(result.current.data?.remaining).toBe(4));

    respondWith({ ...AUTH_CREDITS, remaining: 3 });
    await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.credits });

    await waitFor(() => expect(result.current.data?.remaining).toBe(3));
  });
});

describe("request cancellation", () => {
  it("hands React Query's abort signal to fetch", async () => {
    respondWith(AUTH_CREDITS);

    const { result } = renderHook(() => useCredits(), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(global.fetch).toHaveBeenCalledWith(
      "/api/sessions/usage",
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
  });

  it("aborts the request when its last reader unmounts", async () => {
    (global.fetch as jest.Mock).mockImplementationOnce(() => new Promise(() => {}));

    const { unmount } = renderHook(() => useCredits(), { wrapper });
    const { signal } = (global.fetch as jest.Mock).mock.calls[0][1] as { signal: AbortSignal };
    unmount();

    await waitFor(() => expect(signal.aborted).toBe(true));
  });
});
