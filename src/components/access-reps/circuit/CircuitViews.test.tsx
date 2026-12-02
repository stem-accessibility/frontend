// @vitest-environment jsdom
// A saved circuit in the representation menu: every circuit view, keyboard moves in Explore,
// real table headers, and SVGs shown only as images.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import RepresentationBrowser from "../RepresentationBrowser";
import type { FlowchartData } from "../../../types/types";
import halfAdder from "./fixtures/half-adder.json";
import toggle from "./fixtures/toggle.json";

vi.mock("../../../lib/supabaseClient", () => ({ supabase: {}, DEV_AUTH: true }));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const half = halfAdder as unknown as FlowchartData;
const tff = toggle as unknown as FlowchartData;

function show(data: FlowchartData, view: string) {
  render(
    <RepresentationBrowser
      data={data}
      diagramType="circuit"
      summary={"## Purpose\nAdds two bits."}
      shortAlt="Half adder: XOR and AND gates."
      title="Half adder"
      initialView={view}
    />
  );
}

const options = () =>
  within(screen.getByLabelText("Choose a representation:")).getAllByRole("option").map((o) => o.textContent);

describe("RepresentationBrowser with a circuit", () => {
  it("offers the circuit views, with a timing diagram only when the circuit has a clock", () => {
    show(half, "summary");
    expect(options()).toEqual([
      "Summary",
      "Alt text",
      "Explore the circuit",
      "Connections",
      "Truth table",
      "Tactile",
      "LaTeX (CircuiTikZ)",
      "Braille (.brf)",
    ]);
    cleanup();
    show(tff, "summary");
    expect(options()).toContain("State table");
    expect(options()).toContain("Timing diagram");
  });

  it("falls back to the flowchart views when the circuit data is missing", () => {
    show({ nodes: half.nodes, edges: half.edges } as FlowchartData, "alt");
    expect(options()).toContain("Navigable List");
    expect(options()).not.toContain("Connections");
  });

  it("moves through the circuit with the arrow keys and reads each part out", () => {
    vi.useFakeTimers();
    show(half, "navigable");
    const items = screen.getAllByRole("listitem").filter((li) => li.tabIndex !== undefined && li.closest(".circuit-explore"));
    expect(items.map((li) => li.tabIndex)).toEqual([0, -1, -1, -1, -1, -1]);

    items[0].focus();
    fireEvent.keyDown(items[0], { key: "ArrowRight" }); // A's first output is G1
    act(() => vi.advanceTimersByTime(50));
    expect(document.activeElement).toBe(items[2]);
    expect(items[2].tabIndex).toBe(0);
    expect(screen.getByRole("status").textContent).toBe(
      "G1, XOR gate, 3 of 6. From A (into pin 1), B (into pin 2). To Output S."
    );

    fireEvent.keyDown(items[2], { key: "End" });
    act(() => vi.advanceTimersByTime(50));
    expect(document.activeElement).toBe(items[5]);
    fireEvent.keyDown(items[5], { key: "ArrowLeft" }); // output C comes from G2
    act(() => vi.advanceTimersByTime(50));
    expect(document.activeElement).toBe(items[3]);
  });

  it("jumps to a part from the jump buttons", () => {
    show(half, "navigable");
    fireEvent.click(screen.getByRole("button", { name: "Jump to output S" }));
    const s = screen.getAllByRole("listitem").find((li) => li.textContent?.startsWith("Output S"));
    expect(document.activeElement).toBe(s);
  });

  it("gives the truth table grouped column headers and a written reading", () => {
    show(half, "table");
    const table = screen.getByRole("table");
    const headers = within(table).getAllByRole("columnheader").map((th) => th.textContent);
    expect(headers).toEqual(["Inputs", "Outputs", "A", "B", "S", "C"]);
    expect(within(table).getAllByRole("row")).toHaveLength(2 + 4);
    expect(screen.getByText("S is 1 when: A=0, B=1; A=1, B=0.")).toBeTruthy();
    expect(screen.getByText("S = A XOR B")).toBeTruthy();
  });

  it("shows the timing run with the cycle as a row header", () => {
    show(tff, "timing");
    const table = screen.getByRole("table");
    expect(within(table).getAllByRole("rowheader").length).toBeGreaterThan(0);
    expect(screen.getByRole("heading", { name: "Each signal over time" })).toBeTruthy();
  });

  it("shows the tactile graphic and key as images, with the key as text too", () => {
    show(half, "tactile");
    const imgs = screen.getAllByRole("img") as HTMLImageElement[];
    expect(imgs.length).toBe(2);
    for (const img of imgs) expect(img.src.startsWith("data:image/svg+xml")).toBe(true);
    expect(document.querySelector(".circuit-view svg")).toBeNull();
    expect(screen.getByText("G1: XOR of A, B")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Download braille key (.brf)" })).toBeTruthy();
  });

  it("explains why there is no LaTeX picture and still offers the code", () => {
    show(half, "latex");
    // Saved without TeX, so the picture falls back to the tactile schematic.
    const img = screen.getByRole("img") as HTMLImageElement;
    expect(img.src.startsWith("data:image/svg+xml")).toBe(true);
    expect(screen.getByRole("button", { name: "Download .tex file" })).toBeTruthy();
    expect(screen.getByText("Show the LaTeX code")).toBeTruthy();
    expect(document.querySelector("pre code")?.textContent).toContain("circuitikz");
  });
});
