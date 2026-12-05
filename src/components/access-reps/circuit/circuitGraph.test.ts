// The sentences the Explore and Connections views read out, checked on circuits the backend built.
import { describe, expect, it } from "vitest";
import type { CircuitData } from "../../../types/circuit";
import halfAdder from "./fixtures/half-adder.json";
import toggle from "./fixtures/toggle.json";
import {
  buildCircuitGraph,
  describePart,
  drivenBy,
  drives,
  signalSequences,
  svgDataUrl,
  whenIsEachOutputOne,
} from "./circuitGraph";

const half = halfAdder.circuit as unknown as CircuitData;
const tff = toggle.circuit as unknown as CircuitData;

describe("buildCircuitGraph", () => {
  it("lists inputs, then gates, then outputs", () => {
    const g = buildCircuitGraph(half.ir);
    expect(g.parts.map((p) => p.node.label)).toEqual(["A", "B", "G1", "G2", "S", "C"]);
    expect(g.parts.map((p) => p.index)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it("says what drives each part and what it drives, with gate pins counted from 1", () => {
    const g = buildCircuitGraph(half.ir);
    const g1 = g.byId.get("G1")!;
    expect(drivenBy(g, g1)).toBe("A (into pin 1), B (into pin 2)");
    expect(drives(g, g1)).toBe("Output S");
    expect(drivenBy(g, g.byId.get("A")!)).toBe("None (circuit input)");
    expect(drives(g, g.byId.get("out:S")!)).toBe("None (circuit output)");
    expect(describePart(g, g1)).toBe(
      "G1, XOR gate, 3 of 6. From A (into pin 1), B (into pin 2). To Output S."
    );
  });

  it("names block pins", () => {
    const g = buildCircuitGraph(tff.ir);
    const ff = g.byId.get("FF1")!;
    expect(ff.type).toBe("T flip-flop");
    expect(drivenBy(g, ff)).toBe("T (into pin T), CLK (into pin CLK)");
    expect(describePart(g, g.byId.get("T")!)).toBe("T, Input, 1 of 4. From none. To FF1 pin T.");
  });

  it("copes with no circuit", () => {
    expect(buildCircuitGraph(null).parts).toEqual([]);
  });
});

describe("tables read as sentences", () => {
  it("says when each output is 1", () => {
    expect(whenIsEachOutputOne(half.logic.truth_table!)).toEqual([
      "S is 1 when: A=0, B=1; A=1, B=0.",
      "C is 1 when: A=1, B=1.",
    ]);
  });

  it("reads each signal of a timing run as a sequence, without the cycle number", () => {
    const lines = signalSequences(tff.logic.timing!);
    expect(lines.map((l) => l.split(":")[0])).toEqual(["T", "FF1", "Q"]);
    expect(lines[0]).toMatch(/^T: [01](, [01])*$/);
  });
});

describe("svgDataUrl", () => {
  it("makes a data URL so the SVG goes into an <img>, not the page", () => {
    const url = svgDataUrl('<svg xmlns="http://www.w3.org/2000/svg"><script>x()</script></svg>');
    expect(url.startsWith("data:image/svg+xml;charset=utf-8,")).toBe(true);
    expect(url).not.toContain("<");
  });
});
