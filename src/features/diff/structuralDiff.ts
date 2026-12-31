// Screen-reader-friendly structural diff between an original figure and a cloned copy.
// Produces clear, plain-language change lists across flowcharts, data structures, circuits,
// charts, and described images.

import { normalizeDiagramType } from "../../imageTypes/diagramTypes";
import type { FlowchartData } from "../../types/types";
import { circuitOf } from "../circuits/circuitData";

export type DiffSnapshot = {
  type?: string | null;
  title?: string | null;
  shortAlt?: string | null;
  summary?: string | null;
  data: FlowchartData;
};

export type DiffSection = {
  heading: string;
  items: string[];
};

export type StructuralDiffResult = {
  totalChanges: number;
  sections: DiffSection[];
};

function clean(s?: string | null): string {
  return (s ?? "").trim();
}

function diffMetadata(orig: DiffSnapshot, curr: DiffSnapshot): string[] {
  const items: string[] = [];
  const origTitle = clean(orig.title);
  const currTitle = clean(curr.title);
  const defaultCloneTitle = origTitle ? `${origTitle} (Copy)` : "Untitled copy";
  if (origTitle !== currTitle && currTitle !== defaultCloneTitle) {
    items.push(`Title changed from "${origTitle || "(untitled)"}" to "${currTitle || "(untitled)"}".`);
  }
  if (clean(orig.shortAlt) !== clean(curr.shortAlt)) {
    items.push("Short alt text was updated.");
  }
  if (clean(orig.summary) !== clean(curr.summary)) {
    items.push("Long description was updated.");
  }
  return items;
}

function diffNodesAndEdges(orig: FlowchartData, curr: FlowchartData): DiffSection[] {
  const origNodes = new Map((orig?.nodes ?? []).map((n) => [n.id, n]));
  const currNodes = new Map((curr?.nodes ?? []).map((n) => [n.id, n]));

  const nodeItems: string[] = [];
  for (const [id, n] of currNodes) {
    const prev = origNodes.get(id);
    if (!prev) {
      nodeItems.push(`Added node "${clean(n.label) || id}" (${n.shape || "shape"}).`);
    } else {
      if (clean(prev.label) !== clean(n.label)) {
        nodeItems.push(`Renamed node ${id} from "${clean(prev.label) || id}" to "${clean(n.label) || id}".`);
      }
      if ((prev.shape || "") !== (n.shape || "")) {
        nodeItems.push(`Changed shape of "${clean(n.label) || id}" from ${prev.shape || "default"} to ${n.shape || "default"}.`);
      }
    }
  }
  for (const [id, prev] of origNodes) {
    if (!currNodes.has(id)) {
      nodeItems.push(`Removed node "${clean(prev.label) || id}".`);
    }
  }

  const labelFor = (map: Map<string, { id: string; label?: string }>, id: string) =>
    clean(map.get(id)?.label) || id;

  const edgeKey = (e: { source: string; destination: string; label?: string }) =>
    `${e.source}->${e.destination}::${clean(e.label)}`;

  const origEdges = new Map((orig?.edges ?? []).map((e) => [edgeKey(e), e]));
  const currEdges = new Map((curr?.edges ?? []).map((e) => [edgeKey(e), e]));

  const edgeItems: string[] = [];
  for (const [k, e] of currEdges) {
    if (!origEdges.has(k)) {
      const lbl = clean(e.label) ? ` labeled "${clean(e.label)}"` : "";
      edgeItems.push(`Added connection from "${labelFor(currNodes, e.source)}" to "${labelFor(currNodes, e.destination)}"${lbl}.`);
    }
  }
  for (const [k, e] of origEdges) {
    if (!currEdges.has(k)) {
      const lbl = clean(e.label) ? ` labeled "${clean(e.label)}"` : "";
      edgeItems.push(`Removed connection from "${labelFor(origNodes, e.source)}" to "${labelFor(origNodes, e.destination)}"${lbl}.`);
    }
  }

  const sections: DiffSection[] = [];
  if (nodeItems.length) sections.push({ heading: "Nodes", items: nodeItems });
  if (edgeItems.length) sections.push({ heading: "Connections", items: edgeItems });
  return sections;
}

function diffCircuits(orig: FlowchartData, curr: FlowchartData): DiffSection[] {
  const oc = circuitOf(orig);
  const cc = circuitOf(curr);
  if (!oc || !cc) return [];

  const partItems: string[] = [];

  const origInputs = new Set(oc.netlist.inputs ?? []);
  const currInputs = new Set(cc.netlist.inputs ?? []);
  for (const inp of currInputs) if (!origInputs.has(inp)) partItems.push(`Added input "${inp}".`);
  for (const inp of origInputs) if (!currInputs.has(inp)) partItems.push(`Removed input "${inp}".`);

  const origGates = new Map((oc.netlist.gates ?? []).map((g) => [g.id, g]));
  const currGates = new Map((cc.netlist.gates ?? []).map((g) => [g.id, g]));
  for (const [id, g] of currGates) {
    const prev = origGates.get(id);
    if (!prev) {
      partItems.push(`Added gate ${id} (${g.type}) with inputs [${(g.inputs ?? []).join(", ")}].`);
    } else {
      if (prev.type !== g.type) {
        partItems.push(`Changed gate ${id} type from ${prev.type} to ${g.type}.`);
      }
      if ((prev.inputs ?? []).join(",") !== (g.inputs ?? []).join(",")) {
        partItems.push(`Changed gate ${id} inputs from [${(prev.inputs ?? []).join(", ")}] to [${(g.inputs ?? []).join(", ")}].`);
      }
    }
  }
  for (const [id, prev] of origGates) {
    if (!currGates.has(id)) partItems.push(`Removed gate ${id} (${prev.type}).`);
  }

  const origOuts = new Map((oc.netlist.outputs ?? []).map((o) => [o.name, o.source]));
  const currOuts = new Map((cc.netlist.outputs ?? []).map((o) => [o.name, o.source]));
  for (const [name, src] of currOuts) {
    if (!origOuts.has(name)) partItems.push(`Added output "${name}" driven by ${src}.`);
    else if (origOuts.get(name) !== src) {
      partItems.push(`Changed output "${name}" source from ${origOuts.get(name)} to ${src}.`);
    }
  }
  for (const [name] of origOuts) {
    if (!currOuts.has(name)) partItems.push(`Removed output "${name}".`);
  }

  // Truth / state table deltas when both tables share the same input columns
  const logicItems: string[] = [];
  const ott = oc.logic?.truth_table;
  const ctt = cc.logic?.truth_table;
  if (ott && ctt && ott.input_count === ctt.input_count && ott.input_count > 0) {
    const inCount = ott.input_count;
    const origInCols = ott.columns.slice(0, inCount);
    const currInCols = ctt.columns.slice(0, inCount);
    if (origInCols.join(",") === currInCols.join(",")) {
      const origOutCols = ott.columns.slice(inCount);
      const currOutCols = ctt.columns.slice(inCount);
      const sharedOuts = currOutCols.filter((c) => origOutCols.includes(c));
      const origByKey = new Map(ott.rows.map((r) => [r.slice(0, inCount).join(","), r]));
      for (const crow of ctt.rows) {
        const key = crow.slice(0, inCount).join(",");
        const orow = origByKey.get(key);
        if (!orow) continue;
        const inputDesc = currInCols.map((c, i) => `${c}=${crow[i]}`).join(", ");
        for (const outName of sharedOuts) {
          const oi = inCount + origOutCols.indexOf(outName);
          const ci = inCount + currOutCols.indexOf(outName);
          if (orow[oi] !== crow[ci]) {
            logicItems.push(`For ${inputDesc}: output ${outName} changed from ${orow[oi]} to ${crow[ci]}.`);
          }
        }
      }
    }
  }

  const sections: DiffSection[] = [];
  if (partItems.length) sections.push({ heading: "Circuit parts & wiring", items: partItems });
  if (logicItems.length) {
    const capped = logicItems.length > 20 ? [...logicItems.slice(0, 20), `…and ${logicItems.length - 20} more truth-table row changes.`] : logicItems;
    sections.push({ heading: "Truth / state table changes", items: capped });
  }
  return sections;
}

function diffCharts(orig: FlowchartData, curr: FlowchartData): DiffSection[] {
  const oRaw = orig as unknown as { dataset?: { columns?: string[]; rows?: Record<string, unknown>[] }; config?: Record<string, unknown> };
  const cRaw = curr as unknown as { dataset?: { columns?: string[]; rows?: Record<string, unknown>[] }; config?: Record<string, unknown> };
  const oCols = Array.isArray(oRaw?.dataset?.columns) ? oRaw.dataset!.columns! : [];
  const cCols = Array.isArray(cRaw?.dataset?.columns) ? cRaw.dataset!.columns! : [];
  const oRows = Array.isArray(oRaw?.dataset?.rows) ? oRaw.dataset!.rows! : [];
  const cRows = Array.isArray(cRaw?.dataset?.rows) ? cRaw.dataset!.rows! : [];

  const dataItems: string[] = [];
  const oColSet = new Set(oCols);
  const cColSet = new Set(cCols);
  for (const col of cCols) if (!oColSet.has(col)) dataItems.push(`Added column "${col}".`);
  for (const col of oCols) if (!cColSet.has(col)) dataItems.push(`Removed column "${col}".`);

  const sharedCols = cCols.filter((c) => oColSet.has(c));
  const minRows = Math.min(oRows.length, cRows.length);
  for (let i = 0; i < minRows; i++) {
    for (const col of sharedCols) {
      const ov = String(oRows[i]?.[col] ?? "");
      const cv = String(cRows[i]?.[col] ?? "");
      if (ov !== cv) {
        dataItems.push(`Row ${i + 1}, column "${col}" changed from "${ov}" to "${cv}".`);
      }
    }
  }
  if (cRows.length > oRows.length) {
    dataItems.push(`Added ${cRows.length - oRows.length} data ${cRows.length - oRows.length === 1 ? "row" : "rows"}.`);
  } else if (oRows.length > cRows.length) {
    dataItems.push(`Removed ${oRows.length - cRows.length} data ${oRows.length - cRows.length === 1 ? "row" : "rows"}.`);
  }

  const configItems: string[] = [];
  if (JSON.stringify(oRaw?.config ?? {}) !== JSON.stringify(cRaw?.config ?? {})) {
    configItems.push("Chart display or sonification settings were updated.");
  }

  const sections: DiffSection[] = [];
  if (dataItems.length) {
    const capped = dataItems.length > 25 ? [...dataItems.slice(0, 25), `…and ${dataItems.length - 25} more data changes.`] : dataItems;
    sections.push({ heading: "Data table changes", items: capped });
  }
  if (configItems.length) sections.push({ heading: "Chart settings", items: configItems });
  return sections;
}

export function computeStructuralDiff(orig: DiffSnapshot, curr: DiffSnapshot): StructuralDiffResult {
  const type = normalizeDiagramType(curr.type ?? orig.type);
  const sections: DiffSection[] = [];

  const meta = diffMetadata(orig, curr);
  if (meta.length) sections.push({ heading: "Title & descriptions", items: meta });

  if (type === "circuit") {
    sections.push(...diffCircuits(orig.data, curr.data));
  } else if (type === "chart") {
    sections.push(...diffCharts(orig.data, curr.data));
  } else if (type !== "described") {
    sections.push(...diffNodesAndEdges(orig.data, curr.data));
  }

  const totalChanges = sections.reduce((sum, s) => sum + s.items.length, 0);
  return { totalChanges, sections };
}
