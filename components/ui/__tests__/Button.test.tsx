/**
 * @jest-environment jsdom
 */
import { createRef } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { Button } from "../Button";

describe("Button", () => {
  it("defaults to type=button so it never submits a form by accident", () => {
    render(<Button>Save</Button>);
    expect(screen.getByRole("button", { name: "Save" })).toHaveAttribute("type", "button");
  });

  it("does not submit an enclosing form when no type is given", () => {
    const onSubmit = jest.fn((e: React.SubmitEvent<HTMLFormElement>) => e.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <Button>Cancel</Button>
      </form>
    );
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("still submits when type=submit is passed explicitly", () => {
    const onSubmit = jest.fn((e: React.SubmitEvent<HTMLFormElement>) => e.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <Button type="submit">Send</Button>
      </form>
    );
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("passes ref through to the underlying <button> (React 19 ref as a prop)", () => {
    const ref = createRef<HTMLButtonElement>();
    render(<Button ref={ref}>Focus me</Button>);
    expect(ref.current).toBe(screen.getByRole("button", { name: "Focus me" }));
  });

  it("forwards native props and merges className with its own styles", () => {
    render(
      <Button aria-label="Close dialog" disabled className="w-full">
        X
      </Button>
    );
    const button = screen.getByRole("button", { name: "Close dialog" });
    expect(button).toBeDisabled();
    expect(button).toHaveClass("w-full");
    expect(button).toHaveClass("inline-flex");
  });
});
