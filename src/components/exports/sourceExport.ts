// Editable, domain-native source downloads for every figure type.
// Each option returns a filename, MIME type, and text content ready for downloadTextFile().

import type { DiagramType } from "../../imageTypes/diagramTypes";
import { isArrayType, normalizeDiagramType } from "../../imageTypes/diagramTypes";
import type { FlowchartData } from "../../types/types";
import { circuitOf } from "../../features/circuits/circuitData";
import { jsonToMermaid } from "../../services/utils";
import { fileNameBase } from "./export-utils";

export type SourceDownloadOption = {
  id: string;
  label: string;
  filename: string;
  mimeType: string;
  content: string;
};

type BuildArgs = {
  type?: string | null;
  data: FlowchartData;
  title?: string | null;
  shortAlt?: string | null;
  summary?: string | null;
};

function csvCell(value: unknown): string {
  const s = value === null || value === undefined ? "" : String(value);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replaceAll('"', '""')}"`;
  }
  return s;
}

export function buildCsv(columns: string[], rows: Array<Record<string, unknown> | unknown[]>): string {
  const header = columns.map(csvCell).join(",");
  const lines = rows.map((row) => {
    if (Array.isArray(row)) {
      return columns.map((_, idx) => csvCell(row[idx])).join(",");
    }
    return columns.map((col) => csvCell(row?.[col])).join(",");
  });
  return [header, ...lines].join("\n") + "\n";
}

function buildMarkdownDocument(title?: string | null, shortAlt?: string | null, summary?: string | null): string {
  const parts: string[] = [];
  const cleanTitle = (title ?? "").trim();
  const cleanAlt = (shortAlt ?? "").trim();
  const cleanSummary = (summary ?? "").trim();

  if (cleanTitle) parts.push(`# ${cleanTitle}`);
  if (cleanAlt) parts.push(`## Short alt text\n\n${cleanAlt}`);
  if (cleanSummary) parts.push(`## Long description\n\n${cleanSummary}`);

  return parts.join("\n\n") + (parts.length ? "\n" : "");
}

function arrayDataToMermaid(type: DiagramType, data: FlowchartData): string {
  const nodes = Array.isArray(data?.nodes) ? data.nodes : [];
  if (nodes.length === 0) return "block-beta\n  columns 1\n";

  // Sort nodes top-to-bottom then left-to-right to reconstruct rows/columns cleanly.
  const sorted = [...nodes].sort((a, b) => {
    const ay = a.coordinates?.[0]?.[1] ?? 0;
    const by = b.coordinates?.[0]?.[1] ?? 0;
    if (Math.abs(ay - by) > 20) return ay - by;
    const ax = a.coordinates?.[0]?.[0] ?? 0;
    const bx = b.coordinates?.[0]?.[0] ?? 0;
    return ax - bx;
  });

  if (type === "arr") {
    const cols = Math.max(1, sorted.length);
    const cells = sorted.map((n, i) => `  c${i}["${String(n.label ?? n.id).replaceAll('"', '\\"')}"]`);
    return `block-beta\n  columns ${cols}\n${cells.join("\n")}\n`;
  }

  // 2D array: group by Y band
  const rows: typeof sorted[] = [];
  for (const node of sorted) {
    const y = node.coordinates?.[0]?.[1] ?? 0;
    const lastRow = rows[rows.length - 1];
    if (!lastRow || Math.abs((lastRow[0].coordinates?.[0]?.[1] ?? 0) - y) > 20) {
      rows.push([node]);
    } else {
      lastRow.push(node);
    }
  }
  const cols = Math.max(1, ...rows.map((r) => r.length));
  const lines: string[] = ["block-beta", `  columns ${cols}`];
  rows.forEach((row, rIdx) => {
    row.forEach((node, cIdx) => {
      lines.push(`  r${rIdx}c${cIdx}["${String(node.label ?? node.id).replaceAll('"', '\\"')}"]`);
    });
  });
  return lines.join("\n") + "\n";
}

export function buildSourceDownloads({
  type: rawType,
  data,
  title,
  shortAlt,
  summary,
}: BuildArgs): SourceDownloadOption[] {
  const type = normalizeDiagramType(rawType);
  const base = fileNameBase(title);
  const options: SourceDownloadOption[] = [];

  if (type === "circuit") {
    const circuit = circuitOf(data);
    if (circuit?.netlist) {
      options.push({
        id: "circuit-netlist",
        label: "Netlist (.json)",
        filename: `${base}-netlist.json`,
        mimeType: "application/json;charset=utf-8",
        content: JSON.stringify(circuit.netlist, null, 2) + "\n",
      });
    }
    if (circuit?.latex?.document?.trim()) {
      options.push({
        id: "circuit-latex",
        label: "CircuiTikZ (.tex)",
        filename: `${base}.tex`,
        mimeType: "application/x-tex;charset=utf-8",
        content: circuit.latex.document,
      });
    }
    const tt = circuit?.logic?.truth_table;
    if (tt && Array.isArray(tt.columns) && tt.columns.length > 0) {
      options.push({
        id: "circuit-table",
        label: circuit?.logic?.sequential ? "State table (.csv)" : "Truth table (.csv)",
        filename: `${base}-${circuit?.logic?.sequential ? "state" : "truth"}-table.csv`,
        mimeType: "text/csv;charset=utf-8",
        content: buildCsv(tt.columns, tt.rows ?? []),
      });
    }
  } else if (type === "chart") {
    const raw = data as unknown as {
      dataset?: { columns?: string[]; rows?: Record<string, unknown>[]; name?: string };
      config?: Record<string, unknown>;
      spec?: Record<string, unknown>;
    };
    const cols = Array.isArray(raw?.dataset?.columns) ? raw.dataset!.columns! : [];
    const rows = Array.isArray(raw?.dataset?.rows) ? raw.dataset!.rows! : [];
    if (cols.length > 0) {
      options.push({
        id: "chart-csv",
        label: "Data table (.csv)",
        filename: `${base}.csv`,
        mimeType: "text/csv;charset=utf-8",
        content: buildCsv(cols, rows),
      });
    }
    if (raw?.spec && typeof raw.spec === "object") {
      options.push({
        id: "chart-vegalite",
        label: "Vega-Lite spec (.json)",
        filename: `${base}-vegalite.json`,
        mimeType: "application/json;charset=utf-8",
        content: JSON.stringify(raw.spec, null, 2) + "\n",
      });
    }
    options.push({
      id: "chart-json",
      label: "Chart source (.json)",
      filename: `${base}-chart.json`,
      mimeType: "application/json;charset=utf-8",
      content: JSON.stringify(data ?? {}, null, 2) + "\n",
    });
  } else if (type !== "described") {
    // Flowchart and Arboretum data structures (tree, bt, ll, arr, 2arr)
    const mermaidBody = isArrayType(type)
      ? arrayDataToMermaid(type, data)
      : jsonToMermaid(data);
    if (mermaidBody.trim()) {
      const header = `%% stem-access-type: ${type}\n`;
      const mermaidText = header + (mermaidBody.endsWith("\n") ? mermaidBody : mermaidBody + "\n");
      options.push({
        id: "diagram-mermaid",
        label: "Mermaid (.mmd)",
        filename: `${base}.mmd`,
        mimeType: "text/plain;charset=utf-8",
        content: mermaidText,
      });
    }
    const jsonPayload = {
      flowchart_type: type,
      nodes: Array.isArray(data?.nodes) ? data.nodes : [],
      edges: Array.isArray(data?.edges) ? data.edges : [],
    };
    options.push({
      id: "diagram-json",
      label: "Figure JSON (.json)",
      filename: `${base}.json`,
      mimeType: "application/json;charset=utf-8",
      content: JSON.stringify(jsonPayload, null, 2) + "\n",
    });
  }

  const md = buildMarkdownDocument(title, shortAlt, summary);
  if (md.trim()) {
    options.push({
      id: "description-md",
      label: "Description (.md)",
      filename: `${base}.md`,
      mimeType: "text/markdown;charset=utf-8",
      content: md,
    });
  }

  return options;
}
