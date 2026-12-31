import { describe, expect, it } from "vitest";
import { parseImportedSource } from "./importSource";
import { buildSourceDownloads } from "../../components/exports/sourceExport";
import type { FlowchartData } from "../../types/types";

describe("parseImportedSource", () => {
  it("parses Mermaid flowchart files", () => {
    const res = parseImportedSource("loop-flow.mmd", "flowchart TD\n  A[Start] --> B[End]");
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.kind).toBe("mermaid");
      expect(res.value.suggestedTitle).toBe("loop flow");
    }
  });

  it("parses circuit netlist JSON files", () => {
    const netlist = JSON.stringify({
      inputs: ["A", "B"],
      gates: [{ id: "G1", type: "XOR", inputs: ["A", "B"] }],
      outputs: [{ name: "S", source: "G1" }],
    });
    const res = parseImportedSource("half-adder-netlist.json", netlist);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.kind).toBe("circuit_netlist");
      expect(res.value.suggestedTitle).toBe("half adder");
    }
  });

  it("parses chart JSON files", () => {
    const chartJson = JSON.stringify({
      dataset: { columns: ["X", "Y"], rows: [{ X: "A", Y: 10 }] },
      config: { chartType: "bar" },
    });
    const res = parseImportedSource("scores-chart.json", chartJson);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.kind).toBe("chart");
      if (res.value.kind === "chart") {
        expect(res.value.dataset.columns).toEqual(["X", "Y"]);
      }
    }
  });

  it("parses CSV files into chart datasets", () => {
    const res = parseImportedSource("lab-data.csv", "Time,Voltage\n0,0.0\n1,3.3\n");
    expect(res.ok).toBe(true);
    if (res.ok && res.value.kind === "chart") {
      expect(res.value.dataset.columns).toEqual(["Time", "Voltage"]);
      expect(res.value.dataset.rows.length).toBe(2);
    }
  });

  it("returns clear errors for invalid JSON or empty files", () => {
    expect(parseImportedSource("empty.mmd", "   ").ok).toBe(false);
    expect(parseImportedSource("broken.json", "{not json").ok).toBe(false);
    expect(parseImportedSource("unknown.json", '{"foo": 1}').ok).toBe(false);
  });

  it("round-trips 2D arrays and binary trees through both Mermaid and JSON exports", () => {
    const grid2d: FlowchartData = {
      nodes: [
        { id: "r0c0", label: "1", shape: "rectangle", coordinates: [[0, 0], [80, 40]] },
        { id: "r0c1", label: "2", shape: "rectangle", coordinates: [[100, 0], [180, 40]] },
        { id: "r1c0", label: "3", shape: "rectangle", coordinates: [[0, 80], [80, 120]] },
        { id: "r1c1", label: "4", shape: "rectangle", coordinates: [[100, 80], [180, 120]] },
      ],
      edges: [],
    };
    const arrDownloads = buildSourceDownloads({ type: "2arr", data: grid2d, title: "Matrix" });
    const arrMmd = arrDownloads.find((d) => d.id === "diagram-mermaid")!;
    const arrJson = arrDownloads.find((d) => d.id === "diagram-json")!;

    const parsedArrMmd = parseImportedSource(arrMmd.filename, arrMmd.content);
    expect(parsedArrMmd.ok).toBe(true);
    if (parsedArrMmd.ok && parsedArrMmd.value.kind === "mermaid") {
      expect(parsedArrMmd.value.suggestedType).toBe("2arr");
    }

    const parsedArrJson = parseImportedSource(arrJson.filename, arrJson.content);
    expect(parsedArrJson.ok).toBe(true);
    if (parsedArrJson.ok && parsedArrJson.value.kind === "diagram_json") {
      expect(parsedArrJson.value.suggestedType).toBe("2arr");
      expect(parsedArrJson.value.data.nodes).toHaveLength(4);
    }

    const btree: FlowchartData = {
      nodes: [
        { id: "n1", label: "10", shape: "circle", coordinates: [[100, 0], [160, 60]] },
        { id: "n2", label: "5", shape: "circle", coordinates: [[20, 100], [80, 160]] },
        { id: "n3", label: "15", shape: "circle", coordinates: [[180, 100], [240, 160]] },
      ],
      edges: [
        { id: "e1", source: "n1", destination: "n2", label: "left" },
        { id: "e2", source: "n1", destination: "n3", label: "right" },
      ],
    };
    const btDownloads = buildSourceDownloads({ type: "bt", data: btree, title: "BST" });
    const btMmd = btDownloads.find((d) => d.id === "diagram-mermaid")!;
    const btJson = btDownloads.find((d) => d.id === "diagram-json")!;

    const parsedBtMmd = parseImportedSource(btMmd.filename, btMmd.content);
    expect(parsedBtMmd.ok).toBe(true);
    if (parsedBtMmd.ok && parsedBtMmd.value.kind === "mermaid") {
      expect(parsedBtMmd.value.suggestedType).toBe("bt");
    }

    const parsedBtJson = parseImportedSource(btJson.filename, btJson.content);
    expect(parsedBtJson.ok).toBe(true);
    if (parsedBtJson.ok && parsedBtJson.value.kind === "diagram_json") {
      expect(parsedBtJson.value.suggestedType).toBe("bt");
      expect(parsedBtJson.value.data.edges).toHaveLength(2);
    }
  });
});
