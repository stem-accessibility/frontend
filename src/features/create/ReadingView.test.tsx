// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import axe from "axe-core";
import ReadingView from "./ReadingView";
import { MAKES } from "./makes";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const png = new File([new Uint8Array(4)], "adder.png", { type: "image/png" });

describe("ReadingView", () => {
  it("shows nothing when nothing is happening", () => {
    const { container } = render(<ReadingView file={null} busy={false} status="" makes={MAKES.circuit} />);
    expect(container.textContent).toBe("");
  });

  it("names the picture, says what is happening in one status line, and lists what it will make", () => {
    render(<ReadingView file={png} busy status="Reading the circuit…" makes={MAKES.circuit} />);
    expect(screen.getByRole("heading", { name: "Reading your picture" })).toBeTruthy();
    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(screen.getByRole("status").textContent).toBe("Reading the circuit…");
    expect(screen.getByRole("heading", { name: "What this will make" })).toBeTruthy();
    expect(screen.getAllByRole("listitem")).toHaveLength(MAKES.circuit.length);
    expect(screen.getByRole("region", { name: "Reading your picture" })).toBeTruthy();
  });

  it("counts seconds for the eye only: the counter is hidden from screen readers and not a live region", () => {
    vi.useFakeTimers();
    render(<ReadingView file={null} busy status="Reading…" makes={[]} />);
    act(() => void vi.advanceTimersByTime(3000));
    const timer = screen.getByText("3 s");
    expect(timer.getAttribute("aria-hidden")).toBe("true");
    expect(timer.closest("[role=status]")).toBeNull();
  });

  it("announces a failure as an alert and says the reading did not finish", () => {
    render(<ReadingView file={png} busy={false} status="This picture doesn't look like a logic circuit." error makes={[]} />);
    expect(screen.getByRole("alert").textContent).toMatch(/doesn't look like a logic circuit/);
    expect(screen.getByRole("heading", { name: "Reading did not finish" })).toBeTruthy();
    expect(screen.queryByText(/\d+ s$/)).toBeNull();
  });

  it("has no accessibility violations while reading or after a failure", async () => {
    const a = render(<ReadingView file={png} busy status="Reading…" makes={MAKES.diagram} />);
    expect((await axe.run(a.container)).violations.map((v) => v.id)).toEqual([]);
    a.unmount();
    const b = render(<ReadingView file={png} busy={false} status="Failed." error makes={[]} />);
    expect((await axe.run(b.container)).violations.map((v) => v.id)).toEqual([]);
  });
});
