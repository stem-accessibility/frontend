// Parse an uploaded editable source file (.mmd, .json, .csv) so students can edit diagrams
// in their preferred editor or assistive technology and re-import them into STEM-Accessibility.

import Papa from "papaparse";
import { normalizeDiagramType, type DiagramType } from "../../imageTypes/diagramTypes";
import type { FlowchartData, ParsedDataset } from "../../types/types";
import { parseMermaidText } from "../diagrams/mermaidText";
import { datasetFromGrid } from "../charts/services/csvParse";

export type ImportedSource =
  | {
      kind: "mermaid";
      mermaidText: string;
      suggestedTitle: string;
      suggestedType?: DiagramType;
    }
  | {
      kind: "diagram_json";
      data: FlowchartData;
      suggestedTitle: string;
      suggestedType?: DiagramType;
    }
  | {
      kind: "circuit_netlist";
      netlist: Record<string, unknown>;
      suggestedTitle: string;
    }
  | {
      kind: "chart";
      dataset: ParsedDataset;
      config?: Record<string, unknown>;
      suggestedTitle: string;
    };

export type ImportParseResult =
  | { ok: true; value: ImportedSource }
  | { ok: false; error: string };

function stemFromFilename(filename: string): string {
  return filename
    .replace(/\.[^.]+$/, "")
    .replace(/-(netlist|chart|vegalite)$/i, "")
    .replace(/[-_]+/g, " ")
    .trim();
}

function isObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

function looksLikeNetlist(obj: Record<string, unknown>): boolean {
  return Array.isArray(obj.inputs) && Array.isArray(obj.gates) && Array.isArray(obj.outputs);
}

function looksLikeFlowchart(obj: Record<string, unknown>): boolean {
  return Array.isArray(obj.nodes) && Array.isArray(obj.edges);
}

function looksLikeChartDataset(obj: Record<string, unknown>): boolean {
  return Array.isArray(obj.columns) && Array.isArray(obj.rows);
}

export function parseImportedSource(filename: string, rawText: string): ImportParseResult {
  const text = rawText.trim();
  if (!text) {
    return { ok: false, error: "This file is empty." };
  }

  const lower = filename.toLowerCase();
  const suggestedTitle = stemFromFilename(filename) || "Imported figure";

  // 1. JSON files: netlist, chart source, or diagram JSON
  if (lower.endsWith(".json") || text.startsWith("{")) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return { ok: false, error: "Could not read JSON: check that the file has valid JSON syntax." };
    }
    if (!isObject(parsed)) {
      return { ok: false, error: "Expected a JSON object describing a figure, circuit netlist, or chart." };
    }

    // Circuit netlist (either raw netlist or wrapped in { circuit: { netlist } })
    if (looksLikeNetlist(parsed)) {
      return { ok: true, value: { kind: "circuit_netlist", netlist: parsed, suggestedTitle } };
    }
    if (isObject(parsed.circuit) && isObject(parsed.circuit.netlist) && looksLikeNetlist(parsed.circuit.netlist)) {
      return { ok: true, value: { kind: "circuit_netlist", netlist: parsed.circuit.netlist, suggestedTitle } };
    }

    // Chart JSON ({ dataset: { columns, rows }, config? })
    if (isObject(parsed.dataset) && looksLikeChartDataset(parsed.dataset)) {
      const ds = parsed.dataset as unknown as ParsedDataset;
      return {
        ok: true,
        value: {
          kind: "chart",
          dataset: {
            name: ds.name || filename,
            columns: ds.columns,
            rows: ds.rows,
          },
          config: isObject(parsed.config) ? parsed.config : undefined,
          suggestedTitle,
        },
      };
    }

    // Flowchart / data structure JSON ({ nodes, edges, flowchart_type? })
    if (looksLikeFlowchart(parsed)) {
      const rawType = typeof parsed.flowchart_type === "string" ? normalizeDiagramType(parsed.flowchart_type) : undefined;
      return {
        ok: true,
        value: {
          kind: "diagram_json",
          data: {
            nodes: parsed.nodes as FlowchartData["nodes"],
            edges: parsed.edges as FlowchartData["edges"],
          },
          suggestedType: rawType,
          suggestedTitle,
        },
      };
    }

    return {
      ok: false,
      error: "Unrecognized JSON format. Upload a figure JSON ({nodes, edges}), a circuit netlist ({inputs, gates, outputs}), or a chart JSON ({dataset}).",
    };
  }

  // 2. CSV files: chart data
  if (lower.endsWith(".csv")) {
    const csv = Papa.parse<string[]>(text, { skipEmptyLines: true });
    if (!csv.data || csv.data.length < 2) {
      return { ok: false, error: "CSV file needs a header row and at least one data row." };
    }
    const { dataset } = datasetFromGrid(csv.data, filename);
    if (!dataset.columns.length || !dataset.rows.length) {
      return { ok: false, error: "Could not read columns and rows from this CSV file." };
    }
    return { ok: true, value: { kind: "chart", dataset, suggestedTitle } };
  }

  // 3. Mermaid / text files (.mmd, .txt, .md)
  const typeMatch = /^\s*%%\s*stem-access-type:\s*([a-z0-9_-]+)/im.exec(text);
  const explicitType = typeMatch ? normalizeDiagramType(typeMatch[1]) : undefined;
  const mermaid = parseMermaidText(text);
  if (mermaid.error) {
    return { ok: false, error: `Could not read Mermaid source: ${mermaid.error}` };
  }

  let suggestedType: DiagramType | undefined = explicitType;
  if (!suggestedType && /^\s*block-beta\b/im.test(text)) {
    // Distinguish 2D arrays from 1D arrays by counting distinct Y bands in the parsed grid.
    const yBands = new Set(
      (mermaid.data.nodes ?? []).map((n) => Math.round((n.coordinates?.[0]?.[1] ?? 0) / 20))
    );
    suggestedType = yBands.size > 1 ? "2arr" : "arr";
  }

  return {
    ok: true,
    value: {
      kind: "mermaid",
      mermaidText: text,
      suggestedTitle: mermaid.title || suggestedTitle,
      suggestedType,
    },
  };
}
