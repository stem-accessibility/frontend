// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { FlowchartViewer } from "./ReactFlowViewer";
import AccessibleMarkdown from "../../components/access-reps/AccessibleMarkdown";
import type { FlowchartData } from "../../types/types";

vi.mock("../../lib/logResearchEvent", () => ({ logResearchEvent: vi.fn() }));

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

const FOCUSABLE =
  'a[href], area[href], button, input, select, textarea, iframe, summary, [contenteditable=""], [contenteditable="true"], [tabindex]';

function focusableInside(root: Element): Element[] {
  return Array.from(root.querySelectorAll(FOCUSABLE)).filter(
    (element) => element.getAttribute("tabindex") !== "-1" && !(element as HTMLButtonElement).disabled
  );
}

describe("FlowchartViewer hiddenFromAssistiveTech", () => {
  it("leaves no focusable elements inside the hidden picture", () => {
    const { container } = render(<FlowchartViewer flowchartData={flowchart} hiddenFromAssistiveTech />);

    const picture = container.querySelector('[data-testid="flowchart-picture"]');
    expect(picture).not.toBeNull();
    expect(container.querySelectorAll(".react-flow__node")).toHaveLength(3);
    expect(focusableInside(picture!)).toEqual([]);
  });

  it("keeps named zoom and fit buttons outside the hidden picture and reachable by Tab", async () => {
    const user = userEvent.setup();
    render(<FlowchartViewer flowchartData={flowchart} hiddenFromAssistiveTech />);

    const group = screen.getByRole("group", { name: "Zoom the flowchart" });
    for (const name of ["Zoom in", "Zoom out", "Fit view"]) {
      const button = within(group).getByRole("button", { name });
      expect(button.closest('[aria-hidden="true"]')).toBeNull();
      expect(button.getAttribute("tabindex")).not.toBe("-1");
    }

    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Zoom in" }));
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Zoom out" }));
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Fit view" }));
  });

  it("uses the hidden-picture behavior in the shared-page Markdown view", () => {
    render(<AccessibleMarkdown content="" flowchartData={flowchart} imageAlt="Flowchart description" />);

    const picture = screen.getByTestId("flowchart-picture");
    const fitView = screen.getByRole("button", { name: "Fit view" });
    expect(picture.getAttribute("aria-hidden")).toBe("true");
    expect(fitView.closest('[aria-hidden="true"]')).toBeNull();
    expect(focusableInside(picture)).toEqual([]);
  });

  it("marks Zoom in unavailable at the maximum zoom without taking focus away", () => {
    render(<FlowchartViewer flowchartData={flowchart} hiddenFromAssistiveTech />);

    const zoomIn = screen.getByRole("button", { name: "Zoom in" });
    zoomIn.focus();
    for (let index = 0; index < 40; index++) fireEvent.click(zoomIn);

    expect(zoomIn).toHaveProperty("disabled", false);
    expect(zoomIn.getAttribute("aria-disabled")).toBe("true");
    expect(document.activeElement).toBe(zoomIn);
    expect(screen.getByRole("button", { name: "Zoom out" }).getAttribute("aria-disabled")).toBe("false");
  });

  it("passes axe checks for hidden focus and named buttons", async () => {
    const { container } = render(<FlowchartViewer flowchartData={flowchart} hiddenFromAssistiveTech />);

    const results = await axe.run(container, {
      runOnly: { type: "rule", values: ["aria-hidden-focus", "button-name", "nested-interactive"] },
    });
    expect(results.violations.map((violation) => violation.id)).toEqual([]);
  });

  it("keeps the editor preview's existing controls and focusable nodes", () => {
    const { container } = render(<FlowchartViewer flowchartData={flowchart} showMiniMap={false} />);

    expect(container.querySelector('[aria-hidden="true"] .react-flow')).toBeNull();
    expect(container.querySelector(".react-flow__controls")).not.toBeNull();
    expect(container.querySelector(".react-flow__node[tabindex='0']")).not.toBeNull();
    expect(screen.queryByRole("group", { name: "Zoom the flowchart" })).toBeNull();
  });
});
