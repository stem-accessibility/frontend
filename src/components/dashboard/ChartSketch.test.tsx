// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import ChartSketch from "./ChartSketch";

afterEach(cleanup);

describe("ChartSketch", () => {
  it("draws bars for a few values and a line for many, and is hidden from assistive technology", () => {
    const a = render(<ChartSketch values={[1, 3, 2]} bars />).container;
    expect(a.querySelectorAll("rect").length).toBe(3);
    expect(a.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    cleanup();
    const b = render(<ChartSketch values={[1, 3, 2, 5]} />).container;
    expect(b.querySelector("polyline")?.getAttribute("points")?.split(" ").length).toBe(4);
  });
  it("copes with all-equal and negative values", () => {
    const { container } = render(<ChartSketch values={[2, 2, 2]} bars />);
    expect(container.innerHTML).not.toMatch(/NaN/);
    cleanup();
    expect(render(<ChartSketch values={[-3, 4]} />).container.innerHTML).not.toMatch(/NaN/);
  });
});
