// @vitest-environment jsdom
// The flowchart picture on shared STEM image pages is hidden from screen readers (the text
// representations describe it). Nothing inside the hidden part may be focusable, or keyboard users
// land on Tab stops a screen reader cannot see or name (axe: aria-hidden-focus). The zoom buttons
// stay outside it, named and reachable, for sighted keyboard-only users.
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import axe from "axe-core";
import { FlowchartViewer } from "./ReactFlowViewer";
import type { FlowchartData } from "../types/types";

// The editable edge logs research events through lib/api, which creates a Supabase client on
// import; CI has no Supabase settings, so keep that module out of this test.
vi.mock("../lib/logResearchEvent", () => ({ logResearchEvent: vi.fn() }));

// React Flow measures its container; jsdom has no layout, so give it a stand-in.
beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

afterEach(cleanup);

const flowchart: FlowchartData = {
  nodes: [
    { id: "a", label: "Start", shape: "oval", coordinates: [[0, 0], [100, 40]] },
    { id: "b", label: "Is it raining?", shape: "diamond", coordinates: [[0, 100], [100, 160]] },
    { id: "c", label: "Take umbrella", shape: "rectangle", coordinates: [[0, 220], [100, 260]] },
  ],
  edges: [
    { id: "a-b", source: "a", destination: "b" },
    { id: "b-c", source: "b", destination: "c", label: "Yes" },
  ],
};

// Everything a browser would let Tab or a script focus, unless taken out with tabindex="-1".
const FOCUSABLE =
  'a[href], area[href], button, input, select, textarea, iframe, summary, [contenteditable=""], [contenteditable="true"], [tabindex]';

function focusableInside(root: Element): Element[] {
  return Array.from(root.querySelectorAll(FOCUSABLE)).filter(
    (el) => el.getAttribute("tabindex") !== "-1" && !(el as HTMLButtonElement).disabled
  );
}

describe("FlowchartViewer hiddenFromAssistiveTech", () => {
  it("leaves nothing focusable inside the aria-hidden picture", () => {
    const { container } = render(<FlowchartViewer flowchartData={flowchart} hiddenFromAssistiveTech />);

    const hidden = container.querySelectorAll('[aria-hidden="true"]');
    expect(hidden.length).toBeGreaterThan(0);
    // The nodes and edges are rendered, just not focusable.
    expect(container.querySelectorAll(".react-flow__node").length).toBe(3);
    for (const region of hidden) {
      expect(focusableInside(region)).toEqual([]);
    }
  });

  it("keeps named zoom buttons outside the hidden picture, in the Tab order", () => {
    render(<FlowchartViewer flowchartData={flowchart} hiddenFromAssistiveTech />);

    const group = screen.getByRole("group", { name: "Zoom the flowchart" });
    for (const name of ["Zoom in", "Zoom out", "Fit view"]) {
      const button = within(group).getByRole("button", { name });
      expect(button.closest('[aria-hidden="true"]')).toBeNull();
      expect(button.getAttribute("tabindex")).not.toBe("-1");
    }
  });

  it("marks Zoom in unavailable at the maximum zoom without taking focus away", () => {
    render(<FlowchartViewer flowchartData={flowchart} hiddenFromAssistiveTech />);

    const zoomIn = screen.getByRole("button", { name: "Zoom in" });
    zoomIn.focus();
    for (let i = 0; i < 40; i++) fireEvent.click(zoomIn);

    expect(zoomIn).toHaveProperty("disabled", false);
    expect(zoomIn.getAttribute("aria-disabled")).toBe("true");
    expect(document.activeElement).toBe(zoomIn);
    expect(screen.getByRole("button", { name: "Zoom out" }).getAttribute("aria-disabled")).toBe("false");
  });

  it("passes axe aria-hidden-focus and button-name", async () => {
    const { container } = render(<FlowchartViewer flowchartData={flowchart} hiddenFromAssistiveTech />);

    const results = await axe.run(container, {
      runOnly: { type: "rule", values: ["aria-hidden-focus", "button-name", "nested-interactive"] },
    });
    expect(results.violations.map((v) => v.id)).toEqual([]);
  });

  it("leaves the editor preview (not hidden) as it was: focusable nodes, React Flow's own controls", () => {
    const { container } = render(<FlowchartViewer flowchartData={flowchart} showMiniMap={false} />);

    expect(container.querySelector('[aria-hidden="true"] .react-flow')).toBeNull();
    expect(container.querySelector(".react-flow__controls")).not.toBeNull();
    expect(screen.queryByRole("group", { name: "Zoom the flowchart" })).toBeNull();
  });
});
