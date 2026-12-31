import { describe, expect, it } from "vitest";
import { buildLatexTurnInDocument, buildWordDocumentHtml, escapeLatex } from "./turnInExport";
import type { FlowchartData } from "../../types/types";

describe("turnInExport", () => {
  it("escapes special LaTeX characters safely without double-escaping backslashes", () => {
    expect(escapeLatex("A_1 & B_2 = 50%")).toBe("A\\_1 \\& B\\_2 = 50\\%");
    expect(escapeLatex("\\alpha + {x}")).toBe("\\textbackslash{}alpha + \\{x\\}");
  });

  it("builds a Word (.doc) document with figure elements, alt text, and notes", async () => {
    const data: FlowchartData = {
      nodes: [
        { id: "A", label: "Start", shape: "rectangle", coordinates: [[0, 0], [100, 40]] },
        { id: "B", label: "Done", shape: "rectangle", coordinates: [[0, 80], [100, 120]] },
      ],
      edges: [{ id: "e1", source: "A", destination: "B", label: "next" }],
    };
    const html = await buildWordDocumentHtml({
      type: "flowchart",
      data,
      title: "Homework 1",
      shortAlt: "Two-step process.",
      summary: "Start leads to Done.",
      notes: [{ note_id: "1", target_key: "node:A", target_label: "Node: Start", body: "Base case" }],
    });
    expect(html).toContain("xmlns:w=");
    expect(html).toContain("<h1>Homework 1</h1>");
    expect(html).toContain("Two-step process.");
    expect(html).toContain("Figure connections");
    expect(html).toContain("Node: Start:");
    expect(html).toContain("Base case");
  });

  it("builds a compilable LaTeX (.tex) document for a circuit including CircuiTikZ and truth table", () => {
    const data = {
      nodes: [],
      edges: [],
      circuit: {
        netlist: { inputs: ["A", "B"], gates: [{ id: "G1", type: "XOR", inputs: ["A", "B"] }], outputs: [{ name: "S", source: "G1" }] },
        ir: { nodes: [], edges: [] },
        logic: {
          sequential: false,
          expressions: [{ name: "S", text: "A XOR B", latex: "A \\oplus B" }],
          truth_table: { columns: ["A", "B", "S"], input_count: 2, rows: [[0, 0, 0], [0, 1, 1]] },
        },
        latex: { document: "", environment: "\\begin{circuitikz}\\draw (0,0) node[xor port]{};\\end{circuitikz}" },
        tactile: {},
        validation: {},
        render: {},
        description: {},
        meta: {},
      },
    } as unknown as FlowchartData;

    const tex = buildLatexTurnInDocument({
      type: "circuit",
      data,
      title: "Half Adder",
      shortAlt: "XOR gate half adder.",
      summary: "Outputs sum S.",
    });
    expect(tex).toContain("\\DocumentMetadata{");
    expect(tex).toContain("tagging = on");
    expect(tex).toContain("pdfstandard = ua-2");
    expect(tex).toContain("\\usepackage{circuitikz}");
    expect(tex).toContain("\\begin{circuitikz}[alt={XOR gate half adder.}]");
    expect(tex).not.toContain("% Alt text:");
    expect(tex).toContain("A \\oplus B");
    expect(tex).toContain("0 & 1 & 1 \\\\");
  });

  it("prevents CR-based TeX injection in alt text, title, and summary", () => {
    const data = {
      nodes: [],
      edges: [],
      circuit: {
        netlist: { inputs: ["A"], gates: [], outputs: [] },
        ir: { nodes: [], edges: [] },
        logic: { sequential: false, expressions: [], truth_table: null },
        latex: { document: "", environment: "\\begin{circuitikz}[scale=1]\\draw (0,0) node{};\\end{circuitikz}" },
        tactile: {},
        validation: {},
        render: {},
        description: {},
        meta: {},
      },
    } as unknown as FlowchartData;

    const tex = buildLatexTurnInDocument({
      type: "circuit",
      data,
      title: "Safe\r\\write18{id}",
      shortAlt: "Benign\r\\write18{whoami}\n}injected",
      summary: "Line 1\r\\input{/etc/passwd}",
    });
    expect(tex).not.toContain("\r");
    expect(tex).not.toContain("\\write18");
    expect(tex).not.toContain("\\input{");
    expect(tex).toContain("alt={Benign \\textbackslash{}write18\\{whoami\\} \\}injected}");
  });

  it("builds a LaTeX table for a chart", () => {
    const data = {
      nodes: [],
      edges: [],
      dataset: { columns: ["X", "Y"], rows: [{ X: "Alpha", Y: 42 }] },
      config: { chartType: "bar" },
    } as unknown as FlowchartData;
    const tex = buildLatexTurnInDocument({
      type: "chart",
      data,
      title: "Lab Results",
      shortAlt: "Bar chart of results.",
    });
    expect(tex).toContain("\\begin{tabular}{l l}");
    expect(tex).toContain("Alpha & 42 \\\\");
  });
});
