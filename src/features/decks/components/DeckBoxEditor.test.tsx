// @vitest-environment jsdom
// Boxes on a slide can be added, moved, resized and removed from the keyboard, and each change
// is announced.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import DeckBoxEditor, { type EditBox } from "./DeckBoxEditor";
import axe from "axe-core";
import { fixBox, moveBox } from "./boxGeometry";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function Harness({ start }: { start: EditBox[] }) {
  const [boxes, setBoxes] = useState(start);
  return (
    <>
      <DeckBoxEditor page={3} imageUrl="data:image/png;base64,AA==" boxes={boxes} onChange={setBoxes} />
      <pre data-testid="boxes">{JSON.stringify(boxes.map((b) => b.box))}</pre>
    </>
  );
}

const current = () => JSON.parse(screen.getByTestId("boxes").textContent || "[]");
const announced = () => {
  act(() => vi.advanceTimersByTime(50));
  return screen.getByRole("status").textContent;
};

describe("DeckBoxEditor", () => {
  it("moves a box with the arrow keys and resizes it with Shift, announcing each change", () => {
    vi.useFakeTimers();
    render(<Harness start={[{ key: "a", diagram_id: "a", box: [100, 100, 300, 300], origin: "found", kind: "circuit", skipped: false }]} />);
    const box = screen.getByRole("group", { name: /^Box 1: left 100/ });

    fireEvent.keyDown(box, { key: "ArrowRight" });
    expect(current()).toEqual([[110, 100, 310, 300]]);
    expect(announced()).toBe("Box 1: left 110, top 100, right 310, bottom 300.");

    fireEvent.keyDown(box, { key: "ArrowDown", shiftKey: true });
    expect(current()).toEqual([[110, 100, 310, 310]]);

    fireEvent.keyDown(box, { key: "ArrowLeft", shiftKey: true });
    expect(current()).toEqual([[110, 100, 300, 310]]);
  });

  it("leaves no announcement timer running once the editor is closed", () => {
    vi.useFakeTimers();
    const { unmount } = render(<Harness start={[{ key: "a", box: [100, 100, 300, 300], kind: "circuit", skipped: false }]} />);
    fireEvent.keyDown(screen.getByRole("group", { name: /^Box 1: left/ }), { key: "ArrowRight" });
    expect(vi.getTimerCount()).toBe(1); // the announcement is waiting its 20 ms
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("announces only the latest message when two changes come close together", () => {
    vi.useFakeTimers();
    render(<Harness start={[{ key: "a", box: [100, 100, 300, 300], kind: "circuit", skipped: false }]} />);
    const box = screen.getByRole("group", { name: /^Box 1: left/ });
    fireEvent.keyDown(box, { key: "ArrowRight" });
    fireEvent.keyDown(box, { key: "ArrowRight" });
    expect(vi.getTimerCount()).toBe(1);
    expect(announced()).toBe("Box 1: left 120, top 100, right 320, bottom 300.");
  });

  it("doesn't let a box leave the slide", () => {
    render(<Harness start={[{ key: "a", box: [0, 0, 100, 100], kind: "circuit", skipped: false }]} />);
    const box = screen.getByRole("group", { name: /^Box 1: left/ });
    fireEvent.keyDown(box, { key: "ArrowLeft" });
    fireEvent.keyDown(box, { key: "ArrowUp" });
    expect(current()).toEqual([[0, 0, 100, 100]]);
  });

  it("adds a box and puts focus on it, and Delete removes it", () => {
    vi.useFakeTimers();
    render(<Harness start={[]} />);
    expect(screen.getByText("No boxes on this slide yet.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Add a box" }));
    const box = screen.getByRole("group", { name: /^Box 1: left/ });
    expect(document.activeElement).toBe(box);
    expect(announced()).toMatch(/^Box 1: left 300, top 300, right 700, bottom 700 added/);

    fireEvent.keyDown(box, { key: "Delete" });
    expect(current()).toEqual([]);
    expect(announced()).toBe("Box 1 removed. 0 boxes on slide 3.");
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Add a box" }));
  });

  it("moves focus to the next box when one is removed, so focus never drops to the page", () => {
    render(
      <Harness
        start={[
          { key: "a", box: [100, 100, 300, 300], kind: "circuit", skipped: false },
          { key: "b", box: [500, 500, 700, 700], kind: "circuit", skipped: false },
        ]}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "Remove box 1" }));
    expect(document.activeElement).toBe(screen.getByRole("group", { name: /^Box 1: left 500/ }));
  });

  it("takes exact positions typed into the number fields", () => {
    render(<Harness start={[{ key: "a", box: [100, 100, 300, 300], origin: "drawn", kind: "circuit", skipped: false }]} />);
    expect(screen.getByRole("group", { name: "Box 1 (drawn by you)" })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Right edge"), { target: { value: "450" } });
    expect(current()).toEqual([[100, 100, 450, 300]]);
    fireEvent.click(screen.getByRole("button", { name: "Remove box 1" }));
    expect(current()).toEqual([]);
  });
});

describe("box geometry", () => {
  it("puts corners in order and keeps a minimum size inside the slide", () => {
    expect(fixBox([300, 400, 100, 200])).toEqual([100, 200, 300, 400]);
    expect(fixBox([995, 10, 1000, 12])).toEqual([980, 10, 1000, 30]);
    expect(fixBox([-5, -5, 2000, 50])).toEqual([0, 0, 1000, 50]);
  });

  it("moves a box only as far as the edge", () => {
    expect(moveBox([900, 0, 990, 50], 50, -10)).toEqual([910, 0, 1000, 50]);
  });
});

describe("DeckBoxEditor on a touch screen", () => {
  it("lets a finger scroll the page unless touch drawing is on", () => {
    render(<Harness start={[]} />);
    const surface = document.querySelector(".deck-boxes__surface") as HTMLElement;
    const toggle = screen.getByRole("button", { name: "Draw with touch" });
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    expect(surface.className).not.toMatch(/--touch/);

    fireEvent.pointerDown(surface, { pointerType: "touch", button: 0, clientX: 10, clientY: 10 });
    expect(current()).toEqual([]);

    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    expect(surface.className).toMatch(/--touch/);
    fireEvent.pointerDown(surface, { pointerType: "touch", button: 0, clientX: 10, clientY: 10 });
    expect(current()).toHaveLength(1);
  });

  it("changes a box's kind, sets it aside and brings it back, announcing each", () => {
    vi.useFakeTimers();
    render(
      <Harness
        start={[
          { key: "a", box: [100, 100, 300, 300], kind: "photograph", skipped: false, what: "a heart" },
          { key: "b", box: [500, 500, 700, 700], kind: "decorative", skipped: true, what: "the logo" },
        ]}
      />
    );
    // The box is named with its kind, and the set-aside one says so.
    expect(screen.getByRole("group", { name: /^Box 1: .*, Photograph$/ })).toBeTruthy();
    expect(screen.getByRole("group", { name: /^Box 2: .*, Decorative, set aside$/ })).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Set aside (1)" })).toBeTruthy();

    fireEvent.change(screen.getByLabelText("What kind of figure"), { target: { value: "chart" } });
    expect(screen.getByRole("group", { name: /^Box 1: .*, Chart$/ })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Skip box 1" }));
    expect(announced()).toMatch(/Box 1 set aside/);
    expect(screen.getByRole("heading", { name: "Set aside (2)" })).toBeTruthy();
    expect(screen.queryByLabelText("What kind of figure")).toBeNull();
    expect(screen.getByText("Every box on this slide is set aside.")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Bring back box 2" }));
    expect(announced()).toMatch(/Box 2 brought back as an illustration/);
    expect(screen.getByRole("group", { name: /^Box 2: .*, Illustration$/ })).toBeTruthy();
    expect(screen.getByLabelText("What kind of figure")).toBeTruthy();
  });

  it("has no axe violations with a kind menu, boxes to do and boxes set aside", async () => {
    const { container } = render(
      <Harness
        start={[
          { key: "a", box: [100, 100, 300, 300], kind: "photograph", skipped: false, what: "a heart" },
          { key: "b", box: [500, 500, 700, 700], kind: "decorative", skipped: true, what: "the logo" },
        ]}
      />
    );
    expect((await axe.run(container)).violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
  });
});
