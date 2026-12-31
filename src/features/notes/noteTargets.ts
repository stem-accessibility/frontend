// Extract addressable elements from any figure so students can anchor study notes
// to a specific node, logic gate, or chart row/column rather than only the whole diagram.

import { normalizeDiagramType } from "../../imageTypes/diagramTypes";
import { circuitOf } from "../circuits/circuitData";
import type { FlowchartData } from "../../types/types";

export type NoteTarget = {
  key: string;
  label: string;
};

export function extractNoteTargets(rawType: string | null | undefined, data: FlowchartData | null | undefined): NoteTarget[] {
  if (!data) return [];
  const type = normalizeDiagramType(rawType);
  const targets: NoteTarget[] = [];

  if (type === "circuit") {
    const circuit = circuitOf(data);
    if (!circuit) return [];
    for (const inp of circuit.netlist.inputs ?? []) {
      targets.push({ key: `input:${inp}`, label: `Input: ${inp}` });
    }
    for (const gate of circuit.netlist.gates ?? []) {
      targets.push({ key: `gate:${gate.id}`, label: `Gate ${gate.id} (${gate.type})` });
    }
    for (const out of circuit.netlist.outputs ?? []) {
      targets.push({ key: `output:${out.name}`, label: `Output: ${out.name}` });
    }
    return targets;
  }

  if (type === "chart") {
    const raw = data as unknown as {
      dataset?: { columns?: string[]; rows?: Record<string, unknown>[] };
    };
    const cols = Array.isArray(raw?.dataset?.columns) ? raw.dataset!.columns! : [];
    const rows = Array.isArray(raw?.dataset?.rows) ? raw.dataset!.rows! : [];
    for (const col of cols) {
      targets.push({ key: `col:${col}`, label: `Column: ${col}` });
    }
    const maxRows = Math.min(rows.length, 50);
    for (let i = 0; i < maxRows; i++) {
      const firstCol = cols[0];
      const preview = firstCol ? String(rows[i]?.[firstCol] ?? "").trim() : "";
      targets.push({
        key: `row:${i}`,
        label: preview ? `Row ${i + 1}: ${preview}` : `Row ${i + 1}`,
      });
    }
    return targets;
  }

  if (type === "described") {
    return [];
  }

  const nodes = Array.isArray(data.nodes) ? data.nodes : [];
  for (const node of nodes) {
    const text = (node.label ?? "").trim() || node.id;
    targets.push({ key: `node:${node.id}`, label: `Node: ${text}` });
  }
  return targets;
}
