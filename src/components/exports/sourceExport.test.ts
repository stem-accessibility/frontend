import { describe, expect, it } from "vitest";
import { buildCsv, buildSourceDownloads } from "./sourceExport";
import type { FlowchartData } from "../../types/types";

describe("buildCsv", () => {
  it("escapes commas, quotes, and newlines per RFC 4180", () => {
    const csv = buildCsv(
      ["Name", "Note"],
      [{ Name: 'Ada "Lovelace"', Note: "line 1,\nline 2" }]
    );
    expect(csv).toBe('Name,Note\n"Ada ""Lovelace""","line 1,\nline 2"\n');
  });
});

describe("buildSourceDownloads", () => {
  it("builds Mermaid, JSON, and Markdown for a flowchart", () => {
    const data: FlowchartData = {
      nodes: [
        { id: "A", label: "Start", shape: "rectangle", coordinates: [[0, 0], [100, 40]] },
        { id: "B", label: "End", shape: "rectangle", coordinates: [[0, 80], [100, 120]] },
      ],
      edges: [{ id: "e1", source: "A", destination: "B", label: "next" }],
    };
    const opts = buildSourceDownloads({
      type: "flowchart",
      data,
      title: "Simple Flow",
      shortAlt: "Two steps.",
      summary: "Start connects to End.",
    });
    expect(opts.map((o) => o.id)).toEqual(["diagram-mermaid", "diagram-json", "description-md"]);
    expect(opts[0].filename).toBe("simple-flow.mmd");
    expect(opts[0].content).toContain("Start");
    expect(opts[2].content).toContain("# Simple Flow");
  });

  it("builds block-beta Mermaid for 1D and 2D arrays", () => {
    const data: FlowchartData = {
      nodes: [
        { id: "n1", label: "10", shape: "rectangle", coordinates: [[0, 0], [80, 40]] },
        { id: "n2", label: "20", shape: "rectangle", coordinates: [[100, 0], [180, 40]] },
      ],
      edges: [],
    };
    const opts = buildSourceDownloads({ type: "arr", data, title: "Nums" });
    const mmd = opts.find((o) => o.id === "diagram-mermaid");
    expect(mmd?.content).toContain("block-beta");
    expect(mmd?.content).toContain("columns 2");
    expect(mmd?.content).toContain('"10"');
    expect(mmd?.content).toContain('"20"');
  });

  it("builds CSV, Vega-Lite spec, chart JSON, and Markdown for a chart", () => {
    const data = {
      nodes: [],
      edges: [],
      dataset: {
        columns: ["Course", "Enrollment"],
        rows: [{ Course: "CSE 121", Enrollment: 300 }],
      },
      config: { chartType: "bar" },
      spec: { mark: "bar" },
    } as unknown as FlowchartData;
    const opts = buildSourceDownloads({
      type: "chart",
      data,
      title: "Enrollment",
      shortAlt: "Bar chart.",
    });
    expect(opts.map((o) => o.id)).toEqual([
      "chart-csv",
      "chart-vegalite",
      "chart-json",
      "description-md",
    ]);
    expect(opts[0].content).toBe("Course,Enrollment\nCSE 121,300\n");
  });

  it("builds netlist JSON, CircuiTikZ, truth table CSV, and Markdown for a circuit", () => {
    const data = {
      nodes: [],
      edges: [],
      circuit: {
        netlist: { inputs: ["A", "B"], gates: [{ id: "G1", type: "XOR", inputs: ["A", "B"] }], outputs: [{ name: "S", source: "G1" }] },
        ir: { nodes: [], edges: [] },
        logic: {
          sequential: false,
          expressions: [],
          truth_table: { columns: ["A", "B", "S"], input_count: 2, rows: [[0, 0, 0], [0, 1, 1]] },
        },
        latex: { document: "\\begin{circuitikz}\\end{circuitikz}", environment: "" },
        tactile: {},
        validation: {},
        render: {},
        description: {},
        meta: {},
      },
    } as unknown as FlowchartData;
    const opts = buildSourceDownloads({ type: "circuit", data, title: "Half Adder", shortAlt: "Half adder." });
    expect(opts.map((o) => o.id)).toEqual([
      "circuit-netlist",
      "circuit-latex",
      "circuit-table",
      "description-md",
    ]);
    expect(opts[2].filename).toBe("half-adder-truth-table.csv");
    expect(opts[2].content).toBe("A,B,S\n0,0,0\n0,1,1\n");
  });

  it("builds Markdown only for a described figure", () => {
    const opts = buildSourceDownloads({
      type: "described",
      data: { nodes: [], edges: [] },
      title: "Mitosis",
      shortAlt: "Cell division stages.",
      summary: "Four stages shown left to right.",
    });
    expect(opts.map((o) => o.id)).toEqual(["description-md"]);
  });
});
