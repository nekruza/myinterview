/**
 * @jest-environment jsdom
 */
import React from "react";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { invalidateProfileQueries, usePracticeProfile } from "../profile";
import { QUERY_KEYS } from "../keys";
import { createQueryBuilder } from "@/test-utils/supabase-mock";
import { SessionUserProvider } from "@/lib/session-user";

jest.mock("@/lib/supabase/client", () => ({ createClient: jest.fn() }));
const { createClient } = jest.requireMock("@/lib/supabase/client");

const PROFILE = {
  resume_url: "https://x.supabase.co/resumes/u1/cv.pdf",
  resume_text: "Ten years of shipping",
  experience_level: "senior",
  interview_style: "technical",
  target_role: "Staff Engineer",
};

let queryClient: QueryClient;
let userId: string | null;

function wrapper({ children }: { children: React.ReactNode }) {
  return (
    <SessionUserProvider id={userId} email={null}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </SessionUserProvider>
  );
}

function useSupabase(data: unknown) {
  const builder = createQueryBuilder({ data, error: null });
  createClient.mockReturnValue({ from: jest.fn(() => builder) });
  return builder;
}

beforeEach(() => {
  userId = "user-1";
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});

describe("usePracticeProfile", () => {
  it("reads the practice columns for the signed-in user", async () => {
    const builder = useSupabase(PROFILE);

    const { result } = renderHook(() => usePracticeProfile(), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual(PROFILE);
    expect(builder.eq).toHaveBeenCalledWith("id", "user-1");
    expect(builder.select.mock.calls[0][0]).toContain("resume_text");
  });

  it("returns null for an anonymous visitor without querying", async () => {
    userId = null;
    const builder = useSupabase(PROFILE);

    const { result } = renderHook(() => usePracticeProfile(), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
    expect(builder.select).not.toHaveBeenCalled();
  });
});

describe("invalidateProfileQueries", () => {
  it("marks every cached copy of the profile row stale", async () => {
    for (const key of [QUERY_KEYS.profile, QUERY_KEYS.settingsProfile, QUERY_KEYS.practiceProfile]) {
      queryClient.setQueryData(key, {});
    }

    await invalidateProfileQueries(queryClient);

    for (const key of [QUERY_KEYS.profile, QUERY_KEYS.settingsProfile, QUERY_KEYS.practiceProfile]) {
      expect(queryClient.getQueryState(key)?.isInvalidated).toBe(true);
    }
  });
});
