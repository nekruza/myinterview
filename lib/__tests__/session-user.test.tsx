/**
 * @jest-environment jsdom
 */
import React from "react";
import { renderHook } from "@testing-library/react";
import { SessionUserProvider, useSessionUser } from "../session-user";

function withUser(id: string | null, email: string | null) {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <SessionUserProvider id={id} email={email}>
        {children}
      </SessionUserProvider>
    );
  };
}

describe("useSessionUser", () => {
  it("returns the signed-in user", () => {
    const { result } = renderHook(() => useSessionUser(), {
      wrapper: withUser("user-1", "jane@example.com"),
    });

    expect(result.current).toEqual({ id: "user-1", email: "jane@example.com" });
  });

  it("returns null for an anonymous visitor", () => {
    const { result } = renderHook(() => useSessionUser(), { wrapper: withUser(null, null) });

    expect(result.current).toBeNull();
  });

  it("returns null outside a provider", () => {
    const { result } = renderHook(() => useSessionUser());

    expect(result.current).toBeNull();
  });

  it("keeps the same value across re-renders so readers are not re-rendered", () => {
    const { result, rerender } = renderHook(() => useSessionUser(), {
      wrapper: withUser("user-1", "jane@example.com"),
    });
    const first = result.current;

    rerender();

    expect(result.current).toBe(first);
  });
});
