import { describe, expect, it } from "vitest";
import { computeStructuralDiff } from "./structuralDiff";
import type { FlowchartData } from "../../types/types";

describe("computeStructuralDiff", () => {
  it("reports node and edge additions, renames, and removals for flowcharts", () => {
    const orig: FlowchartData = {
      nodes: [
        { id: "A", label: "Start", shape: "rectangle", coordinates: [[0, 0], [100, 40]] },
        { id: "B", label: "Check", shape: "diamond", coordinates: [[0, 60], [100, 100]] },
      ],
      edges: [{ id: "e1", source: "A", destination: "B" }],
    };
    const curr: FlowchartData = {
      nodes: [
        { id: "A", label: "Begin", shape: "rectangle", coordinates: [[0, 0], [100, 40]] },
        { id: "C", label: "Finish", shape: "circle", coordinates: [[0, 120], [100, 160]] },
      ],
      edges: [{ id: "e2", source: "A", destination: "C", label: "done" }],
    };
    const diff = computeStructuralDiff(
      { type: "flowchart", title: "Flow", data: orig },
      { type: "flowchart", title: "Flow (Copy)", data: curr }
    );
    const all = diff.sections.flatMap((s) => s.items).join("\n");
    expect(all).toContain('Renamed node A from "Start" to "Begin"');
    expect(all).toContain('Added node "Finish"');
    expect(all).toContain('Removed node "Check"');
    expect(all).toContain('Added connection from "Begin" to "Finish" labeled "done"');
  });

  it("reports circuit gate changes and truth-table output deltas", () => {
    const makeCircuit = (gateType: string, ttRows: number[][]) =>
      ({
        nodes: [],
        edges: [],
        circuit: {
          netlist: { inputs: ["A", "B"], gates: [{ id: "G1", type: gateType, inputs: ["A", "B"] }], outputs: [{ name: "Y", source: "G1" }] },
          ir: { nodes: [], edges: [] },
          logic: {
            sequential: false,
            expressions: [],
            truth_table: { columns: ["A", "B", "Y"], input_count: 2, rows: ttRows },
          },
          latex: {},
          tactile: {},
          validation: {},
          render: {},
          description: {},
          meta: {},
        },
      }) as unknown as FlowchartData;

    const diff = computeStructuralDiff(
      { type: "circuit", data: makeCircuit("AND", [[0, 0, 0], [1, 1, 1]]) },
      { type: "circuit", data: makeCircuit("NAND", [[0, 0, 1], [1, 1, 0]]) }
    );
    const all = diff.sections.flatMap((s) => s.items).join("\n");
    expect(all).toContain("Changed gate G1 type from AND to NAND");
    expect(all).toContain("For A=0, B=0: output Y changed from 0 to 1");
    expect(all).toContain("For A=1, B=1: output Y changed from 1 to 0");
  });

  it("reports chart cell and row changes", () => {
    const orig = {
      nodes: [],
      edges: [],
      dataset: { columns: ["Name", "Score"], rows: [{ Name: "Ada", Score: 90 }] },
      config: { chartType: "bar" },
    } as unknown as FlowchartData;
    const curr = {
      nodes: [],
      edges: [],
      dataset: {
        columns: ["Name", "Score"],
        rows: [{ Name: "Ada", Score: 95 }, { Name: "Grace", Score: 99 }],
      },
      config: { chartType: "bar" },
    } as unknown as FlowchartData;
    const diff = computeStructuralDiff({ type: "chart", data: orig }, { type: "chart", data: curr });
    const all = diff.sections.flatMap((s) => s.items).join("\n");
    expect(all).toContain('Row 1, column "Score" changed from "90" to "95"');
    expect(all).toContain("Added 1 data row");
  });

  it("reports zero differences for an untouched clone with the default (Copy) title suffix", () => {
    const data: FlowchartData = {
      nodes: [{ id: "A", label: "Root", shape: "circle", coordinates: [[0, 0], [80, 80]] }],
      edges: [],
    };
    const diff = computeStructuralDiff(
      { type: "bt", title: "BST Example", shortAlt: "A tree.", summary: "Root only.", data },
      { type: "bt", title: "BST Example (Copy)", shortAlt: "A tree.", summary: "Root only.", data }
    );
    expect(diff.totalChanges).toBe(0);
    expect(diff.sections).toEqual([]);
  });
});
