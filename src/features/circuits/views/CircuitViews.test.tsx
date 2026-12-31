// @vitest-environment jsdom
// A saved circuit in the representation menu: every circuit view, keyboard moves in Explore,
// real table headers, and SVGs shown only as images.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import RepresentationBrowser from "../../../components/access-reps/RepresentationBrowser";
import type { FlowchartData } from "../../../types/types";
import halfAdder from "./fixtures/half-adder.json";
import toggle from "./fixtures/toggle.json";

vi.mock("../../../lib/supabaseClient", () => ({ supabase: {}, DEV_AUTH: true }));

afterEach(cleanup);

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
  within(screen.getByLabelText("View as:")).getAllByRole("option").map((o) => o.textContent);

describe("RepresentationBrowser with a circuit", () => {
  it("offers the circuit views, with a timing diagram only when the circuit has a clock", () => {
    show(half, "summary");
    expect(options()).toEqual(["Navigable", "Alt text", "Long description", "Connections", "Truth table"]);
    // Printing and braille sit in a fold that starts closed.
    const fold = document.querySelector("details.print-options") as HTMLDetailsElement;
    expect(fold.open).toBe(false);
    expect(Array.from(fold.querySelectorAll("button")).map((b) => b.textContent)).toEqual([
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
    expect(options()).toContain("Navigable");
    expect(options()).not.toContain("Connections");
  });

  it("is a listbox whose options say what each part connects to, moved through with the arrow keys", () => {
    show(half, "navigable");
    const listbox = screen.getByRole("listbox", { name: "Parts of the circuit" });
    const options = within(listbox).getAllByRole("option");
    expect(options.map((o) => o.tabIndex)).toEqual([0, -1, -1, -1, -1, -1]);
    expect(options[0].getAttribute("aria-selected")).toBe("true");
    expect(options[2].getAttribute("aria-label")).toBe(
      "G1, XOR gate. From A (into pin 1), B (into pin 2). To Output S."
    );

    options[0].focus();
    fireEvent.keyDown(options[0], { key: "ArrowRight" }); // A's first output is G1
    expect(document.activeElement).toBe(options[2]);
    expect(options[2].tabIndex).toBe(0);
    expect(options[2].getAttribute("aria-selected")).toBe("true");
    expect(options[0].getAttribute("aria-selected")).toBe("false");
    // The chosen part's connections are links after the list.
    expect(screen.getByRole("heading", { level: 3, name: "G1, XOR gate" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Go to output S" })).toBeTruthy();

    fireEvent.keyDown(options[2], { key: "End" });
    expect(document.activeElement).toBe(options[5]);
    fireEvent.keyDown(options[5], { key: "ArrowLeft" }); // output C comes from G2
    expect(document.activeElement).toBe(options[3]);
  });

  it("says why Left or Right went nowhere, and puts the list before the jump buttons", () => {
    show(half, "navigable");
    const listbox = screen.getByRole("listbox", { name: "Parts of the circuit" });
    const options = within(listbox).getAllByRole("option");
    const status = screen.getByRole("status");
    expect(status.textContent).toBe("");

    options[0].focus();
    fireEvent.keyDown(options[0], { key: "ArrowLeft" }); // A is a circuit input
    expect(document.activeElement).toBe(options[0]);
    expect(status.textContent).toBe("A is a circuit input, so nothing comes before it.");
    const first = status.firstElementChild;
    fireEvent.keyDown(options[0], { key: "ArrowLeft" }); // pressed again: new text node, announced again
    expect(status.firstElementChild).not.toBe(first);

    fireEvent.keyDown(options[0], { key: "End" });
    expect(status.textContent).toBe("");
    fireEvent.keyDown(options[5], { key: "ArrowRight" }); // output C
    expect(document.activeElement).toBe(options[5]);
    expect(status.textContent).toBe("Output C is a circuit output, so nothing comes after it.");

    // Tabbing in reaches the list before the row of jump buttons.
    const jump = screen.getByRole("navigation", { name: "Jump to a part of the circuit" });
    expect(listbox.compareDocumentPosition(jump) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("has no interactive elements inside the options", () => {
    show(half, "navigable");
    for (const o of screen.getAllByRole("option")) expect(o.querySelector("button, a, input")).toBeNull();
  });

  it("jumps to a part from the jump buttons and the connection links", () => {
    show(half, "navigable");
    fireEvent.click(screen.getByRole("button", { name: "Jump to output S" }));
    const s = screen.getAllByRole("option").find((o) => o.textContent?.startsWith("Output S"));
    expect(document.activeElement).toBe(s);
    fireEvent.click(screen.getByRole("button", { name: "Go to G1" }));
    expect(document.activeElement?.textContent).toMatch(/^G1/);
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

  it("shows an older or partial save without crashing, in every view", () => {
    // Only the three parts circuitOf requires, each cut down: no expressions, next state, tactile,
    // LaTeX, render, description, validation or meta, and IR nodes without pins.
    const c = (tff as unknown as { circuit: Record<string, Record<string, unknown>> }).circuit;
    const stripped = {
      nodes: tff.nodes,
      edges: tff.edges,
      circuit: {
        netlist: { inputs: c.netlist.inputs, gates: c.netlist.gates },
        ir: { nodes: (c.ir.nodes as Record<string, unknown>[]).map(({ in_pins, out_pins, ...n }) => n) },
        logic: { sequential: true, timing: { columns: ["cycle"], groups: ["cycle"] } },
      },
    } as unknown as FlowchartData;
    for (const view of ["summary", "alt", "navigable", "connections", "table", "timing", "tactile", "latex", "braille"]) {
      show(stripped, view);
      expect(screen.getByLabelText("View as:")).toBeTruthy();
      cleanup();
    }
  });

  it("promises the braille key only when the circuit has one", () => {
    show(half, "braille");
    expect(screen.getByText(/the key to the tactile graphic/)).toBeTruthy();
    cleanup();
    const older = JSON.parse(JSON.stringify(half));
    delete older.circuit.tactile.key;
    show(older, "braille");
    expect(screen.queryByText(/the key to the tactile graphic/)).toBeNull();
  });

  it("gives every truth table column group a span of at least one", () => {
    const noInputs = JSON.parse(JSON.stringify(half));
    noInputs.circuit.logic.truth_table = { columns: ["Y"], input_count: 0, rows: [[1]] };
    show(noInputs, "table");
    for (const el of document.querySelectorAll("th[colspan], colgroup[span]")) {
      expect(Number(el.getAttribute("colspan") ?? el.getAttribute("span"))).toBeGreaterThan(0);
    }
    expect(screen.queryByRole("columnheader", { name: "Inputs" })).toBeNull();
    expect(screen.getByRole("columnheader", { name: "Outputs" })).toBeTruthy();
  });
});
