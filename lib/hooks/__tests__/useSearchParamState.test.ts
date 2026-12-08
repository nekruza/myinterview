/**
 * @jest-environment jsdom
 */
import { act, renderHook } from "@testing-library/react";
import { useSearchParamState } from "../useSearchParamState";

let searchParams = new URLSearchParams();
jest.mock("next/navigation", () => ({
  usePathname: () => "/app/peer-practice",
  useSearchParams: () => searchParams,
}));

const TABS = ["all", "weekly"] as const;

let replaceState: jest.SpyInstance;

beforeEach(() => {
  searchParams = new URLSearchParams();
  replaceState = jest.spyOn(window.history, "replaceState").mockImplementation(() => {});
});

afterEach(() => replaceState.mockRestore());

describe("useSearchParamState", () => {
  it("uses the fallback when the param is missing", () => {
    const { result } = renderHook(() => useSearchParamState("tab", TABS, "all"));

    expect(result.current[0]).toBe("all");
  });

  it("reads a valid value from the URL", () => {
    searchParams = new URLSearchParams("tab=weekly");

    const { result } = renderHook(() => useSearchParamState("tab", TABS, "all"));

    expect(result.current[0]).toBe("weekly");
  });

  it("ignores a value it does not know", () => {
    searchParams = new URLSearchParams("tab=admin");

    const { result } = renderHook(() => useSearchParamState("tab", TABS, "all"));

    expect(result.current[0]).toBe("all");
  });

  it("writes the choice to the URL without adding a history entry", () => {
    const { result } = renderHook(() => useSearchParamState("tab", TABS, "all"));

    act(() => result.current[1]("weekly"));

    expect(replaceState).toHaveBeenCalledWith(null, "", "/app/peer-practice?tab=weekly");
  });

  it("drops the param for the fallback and keeps unrelated params", () => {
    searchParams = new URLSearchParams("tab=weekly&ref=email");
    const { result } = renderHook(() => useSearchParamState("tab", TABS, "all"));

    act(() => result.current[1]("all"));

    expect(replaceState).toHaveBeenCalledWith(null, "", "/app/peer-practice?ref=email");
  });

  it("leaves a bare path when nothing else is in the query", () => {
    searchParams = new URLSearchParams("tab=weekly");
    const { result } = renderHook(() => useSearchParamState("tab", TABS, "all"));

    act(() => result.current[1]("all"));

    expect(replaceState).toHaveBeenCalledWith(null, "", "/app/peer-practice");
  });
});
