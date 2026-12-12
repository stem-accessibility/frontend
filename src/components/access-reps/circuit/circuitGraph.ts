// Plain-text helpers for the circuit views: a circuit's parts and wires as a list a person can
// read or move through (who drives each part and what it drives), and the tables read as
// sentences. Ported from the capstone's views.js so the wording matches what was tested with
// screen reader users.

import type { CircuitIR, IRNode, TimingDiagram, TruthTable } from "../../../types/circuit";

export type Link = {
  id: string;
  /** 0-based input pin on a gate, top to bottom. */
  pin: number | null;
  /** Block pin name at the target, e.g. "D" or "CLK". */
  pinName: string | null;
  /** Which output of a block the wire leaves from, e.g. "QN". */
  sourcePin: string | null;
  feedback: boolean;
};

export type Part = {
  node: IRNode;
  index: number;
  /** How to say it in a sentence: "A", "G1", "output S". */
  name: string;
  /** "Input", "Output", "XOR gate", "4-to-1 multiplexer, 4 bits". */
  type: string;
  from: Link[];
  to: Link[];
};

export type CircuitGraph = { parts: Part[]; byId: Map<string, Part> };

const RANK = { input: 0, gate: 1, output: 2 } as const;

/** Inputs first, then parts column by column (top to bottom), then outputs. */
export function buildCircuitGraph(ir: CircuitIR | null | undefined): CircuitGraph {
  const nodes = ir?.nodes ?? [];
  const edges = ir?.edges ?? [];
  const ordered = [...nodes].sort((a, b) => RANK[a.role] - RANK[b.role] || a.level - b.level || b.y - a.y);
  const byId = new Map<string, Part>();
  ordered.forEach((n, index) => {
    const block = n.role === "gate" && n.type_name;
    const width = block && n.width > 1 ? `, ${n.width} bits` : "";
    const base =
      n.role === "input" ? "Input" : n.role === "output" ? "Output" : block ? `${n.type_name}${width}` : `${n.gate_type} gate`;
    byId.set(n.id, {
      node: n,
      index,
      name: n.role === "output" ? `output ${n.label}` : n.label,
      type: n.role === "gate" && n.gate_label ? `${base} (labelled ${n.gate_label})` : base,
      from: [],
      to: [],
    });
  });
  const pinOrder = (pin: number | null | undefined) => (pin === null || pin === undefined ? 99 : pin);
  for (const e of [...edges].sort((a, b) => pinOrder(a.pin) - pinOrder(b.pin))) {
    const s = byId.get(e.source);
    const t = byId.get(e.target);
    if (!s || !t) continue;
    const link = { pin: e.pin ?? null, pinName: e.pin_name ?? null, sourcePin: e.source_pin ?? null, feedback: !!e.feedback };
    t.from.push({ id: e.source, ...link });
    s.to.push({ id: e.target, ...link });
  }
  return { parts: [...byId.values()], byId };
}

/** "pin 2" for a gate, "pin D" for a block. */
export function pinText(link: Link): string {
  if (link.pinName) return `pin ${link.pinName}`;
  return link.pin !== null ? `pin ${link.pin + 1}` : "";
}

function fromName(g: CircuitGraph, link: Link): string {
  const name = g.byId.get(link.id)?.node.label ?? link.id;
  return link.sourcePin ? `${name} output ${link.sourcePin}` : name;
}

/** Where a part's input comes from: "G1 (into pin 2)", "DFF1 output QN (into pin D), fed back". */
export function sourcePhrase(g: CircuitGraph, link: Link): string {
  const pin = pinText(link);
  return `${fromName(g, link)}${pin ? ` (into ${pin})` : ""}${link.feedback ? ", fed back" : ""}`;
}

/** Where a part's output goes: "G3 pin 1", "Output S", "DFF1 pin D from output Q". */
export function targetPhrase(g: CircuitGraph, link: Link): string {
  const t = g.byId.get(link.id);
  if (!t) return link.id;
  const from = link.sourcePin ? ` from output ${link.sourcePin}` : "";
  if (t.node.role === "output") return `Output ${t.node.label}${from}`;
  const pin = pinText(link);
  return `${t.node.label}${pin ? ` ${pin}` : ""}${from}${link.feedback ? ", fed back" : ""}`;
}

export function drivenBy(g: CircuitGraph, p: Part): string {
  if (p.node.role === "input") return "None (circuit input)";
  return p.from.map((l) => sourcePhrase(g, l)).join(", ") || "Nothing connected";
}

export function drives(g: CircuitGraph, p: Part): string {
  return (
    p.to.map((l) => targetPhrase(g, l)).join(", ") ||
    (p.node.role === "output" ? "None (circuit output)" : "Nothing connected")
  );
}

/** What a screen reader hears on arriving at a part. */
export function describePart(g: CircuitGraph, p: Part): string {
  const from = p.from.length ? p.from.map((l) => sourcePhrase(g, l)).join(", ") : "none";
  const to = p.to.length ? p.to.map((l) => targetPhrase(g, l)).join(", ") : "none";
  const label = p.node.role === "output" ? `Output ${p.node.label}` : p.node.label;
  return `${label}, ${p.type}, ${p.index + 1} of ${g.parts.length}. From ${from}. To ${to}.`;
}

/** A data: URL for an SVG string, so it is shown with <img> and never inserted as markup. */
export function svgDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** "S is 1 when: A=0, B=1; A=1, B=0." for each output column. */
export function whenIsEachOutputOne(t: TruthTable): string[] {
  const lines: string[] = [];
  for (let j = t.input_count; j < t.columns.length; j++) {
    const name = t.columns[j];
    const hits = t.rows.filter((r) => r[j] === 1);
    if (hits.length === 0) lines.push(`${name} is always 0.`);
    else if (hits.length === t.rows.length) lines.push(`${name} is always 1.`);
    else
      lines.push(
        `${name} is 1 when: ${hits
          .map((r) =>
            r
              .slice(0, t.input_count)
              .map((v, i) => `${t.columns[i]}=${v}`)
              .join(", ")
          )
          .join("; ")}.`
      );
  }
  return lines;
}

/** Each signal's values over the run, the way a waveform is usually read aloud. */
export function signalSequences(tm: TimingDiagram): string[] {
  return tm.columns.flatMap((c, k) =>
    tm.groups[k] === "cycle" ? [] : [`${c}: ${tm.rows.map((r) => r[k]).join(", ")}`]
  );
}
