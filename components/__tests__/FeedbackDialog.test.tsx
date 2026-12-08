/**
 * @jest-environment jsdom
 */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import React from "react";
import { FeedbackDialog } from "../FeedbackDialog";
import { SessionUserProvider } from "@/lib/session-user";

const insert = jest.fn();
jest.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ from: () => ({ insert }) }),
}));

const toastError = jest.fn();
jest.mock("sonner", () => ({ toast: { error: (...args: unknown[]) => toastError(...args) } }));

function renderDialog(props: Partial<React.ComponentProps<typeof FeedbackDialog>> = {}) {
  const onClose = jest.fn();
  render(
    <SessionUserProvider id="user-1" email="jane@example.com">
      <FeedbackDialog onClose={onClose} {...props} />
    </SessionUserProvider>
  );
  return { onClose };
}

function submitButton() {
  return screen.getByRole("button", { name: "Submit Feedback" }) as HTMLButtonElement;
}

beforeEach(() => {
  insert.mockResolvedValue({ error: null });
});

describe("FeedbackDialog", () => {
  it("cannot be submitted empty", () => {
    renderDialog();

    expect(submitButton().disabled).toBe(true);
  });

  it("records the feedback against the signed-in user and session", async () => {
    const onSubmitted = jest.fn();
    renderDialog({ sessionId: "session-9", onSubmitted });

    fireEvent.click(screen.getByRole("button", { name: "4 stars" }));
    fireEvent.click(screen.getByRole("button", { name: "bug" }));
    fireEvent.change(screen.getByLabelText("Message"), { target: { value: "  Mic cut out  " } });
    fireEvent.click(submitButton());

    await screen.findByText("Thanks for your feedback!");
    expect(insert).toHaveBeenCalledWith({
      user_id: "user-1",
      session_id: "session-9",
      rating: 4,
      message: "Mic cut out",
      category: "bug",
    });
    expect(onSubmitted).toHaveBeenCalledWith({ rating: 4, category: "bug", hasMessage: true });
  });

  it("reports a failed insert instead of thanking the user", async () => {
    insert.mockResolvedValue({ error: { message: "permission denied" } });
    const onSubmitted = jest.fn();
    renderDialog({ onSubmitted });

    fireEvent.click(screen.getByRole("button", { name: "5 stars" }));
    fireEvent.click(submitButton());

    await waitFor(() => expect(toastError).toHaveBeenCalled());
    expect(screen.queryByText("Thanks for your feedback!")).toBeNull();
    expect(onSubmitted).not.toHaveBeenCalled();
  });

  it("closes from the close button and from the backdrop", () => {
    const { onClose } = renderDialog();

    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    fireEvent.click(screen.getByRole("dialog").parentElement!);

    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
