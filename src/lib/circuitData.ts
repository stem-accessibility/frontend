// Reading the circuit out of a STEM image's json_data. Kept apart from the circuit API calls so
// the views on public pages can use it without loading the signed-in API client.

import type {
  CircuitData,
  CircuitDescription,
  CircuitIR,
  ConvertMeta,
  Gate,
  IRNode,
  LatexResult,
  LogicAnalysis,
  Netlist,
  RenderResult,
  TactileResult,
  TimingDiagram,
  TruthTable,
  ValidationReport,
} from "../types/circuit";
import type { LongDescriptionSectionKey, LongDescriptionSections } from "../types/longDescription";
import type { FlowchartData } from "../types/types";

type Loose<T> = { [K in keyof T]?: unknown };

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const list = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const text = (v: unknown): string => (typeof v === "string" ? v : "");
const textOrNull = (v: unknown): string | null => (typeof v === "string" ? v : null);

/**
 * The circuit inside a STEM image's json_data, if it is one, with every list and object the views
 * read filled in. An older or partial save (one written before a field existed, or cut short) then
 * shows what it has instead of throwing and blanking the page, including /p/ and /d/.
 */
export function circuitOf(data: FlowchartData | null | undefined): CircuitData | null {
  const c = data?.circuit as Loose<CircuitData> | undefined;
  if (!isObject(c) || !isObject(c.netlist) || !isObject(c.ir) || !isObject(c.logic)) return null;

  const netlist = c.netlist as Loose<Netlist>;
  const ir = c.ir as Loose<CircuitIR>;
  const logic = c.logic as Loose<LogicAnalysis>;
  const validation = (isObject(c.validation) ? c.validation : {}) as Loose<ValidationReport>;
  const latex = (isObject(c.latex) ? c.latex : {}) as Loose<LatexResult>;
  const tactile = (isObject(c.tactile) ? c.tactile : {}) as Loose<TactileResult>;
  const render = (isObject(c.render) ? c.render : {}) as Loose<RenderResult>;
  const description = (isObject(c.description) ? c.description : {}) as Loose<CircuitDescription>;
  const meta = (isObject(c.meta) ? c.meta : {}) as Loose<ConvertMeta>;
  const table = logic.truth_table as Loose<TruthTable> | null | undefined;
  const timing = logic.timing as Loose<TimingDiagram> | null | undefined;

  return {
    ...(c as CircuitData),
    netlist: {
      ...(netlist as Netlist),
      inputs: list(netlist.inputs),
      gates: list<Gate>(netlist.gates).map((g) => ({ ...g, inputs: list(g?.inputs) })),
      outputs: list(netlist.outputs),
      notes: list(netlist.notes),
    },
    ir: {
      ...(ir as CircuitIR),
      nodes: list<IRNode>(ir.nodes).map((n) => ({
        ...n,
        label: text(n?.label) || text(n?.id),
        in_pins: list(n?.in_pins),
        out_pins: list(n?.out_pins),
      })),
      edges: list(ir.edges),
    },
    validation: { errors: list(validation.errors), warnings: list(validation.warnings) },
    logic: {
      ...(logic as LogicAnalysis),
      expressions: list(logic.expressions),
      next_state: list(logic.next_state),
      state_names: list(logic.state_names),
      sequential: logic.sequential === true,
      truth_table: isObject(table)
        ? { columns: list(table.columns), input_count: Number(table.input_count) || 0, rows: list(table.rows).map((r) => list<number>(r)) }
        : null,
      timing: isObject(timing)
        ? {
            columns: list(timing.columns),
            groups: list(timing.groups),
            rows: list(timing.rows).map((r) => list<number>(r)),
            note: text(timing.note),
          }
        : null,
    },
    latex: { document: text(latex.document), environment: text(latex.environment) },
    tactile: {
      schematic_svg: textOrNull(tactile.schematic_svg),
      key_svg: textOrNull(tactile.key_svg),
      violations: list(tactile.violations),
      extensions: list(tactile.extensions),
      key: list(tactile.key),
    },
    render: { ...(render as RenderResult), available: render.available === true },
    description: {
      summary: text(description.summary),
      purpose: text(description.purpose),
      structure: text(description.structure),
      key_components: text(description.key_components),
      traversal: text(description.traversal),
      main_takeaway: text(description.main_takeaway),
      short_alt: text(description.short_alt),
    },
    meta: { ...(meta as ConvertMeta), timings_ms: isObject(meta.timings_ms) ? (meta.timings_ms as Record<string, number>) : {} },
  };
}

/** The long description in the sections every STEM image uses. */
export function descriptionMarkdown(d: CircuitDescription): string {
  return [
    ["Purpose", d.purpose],
    ["Structure", d.structure],
    ["Key components", d.key_components],
    ["Traversal", d.traversal],
    ["Main takeaway", d.main_takeaway],
  ]
    .filter(([, text]) => text?.trim())
    .map(([h, text]) => `## ${h}\n${text.trim()}`)
    .join("\n\n");
}

const SECTION_FIELD: Record<LongDescriptionSectionKey, keyof CircuitDescription> = {
  purpose: "purpose",
  structure: "structure",
  keyComponents: "key_components",
  traversal: "traversal",
  mainTakeaway: "main_takeaway",
};

const sameText = (a: string, b: string) => a.trim().replace(/\s+/g, " ") === b.trim().replace(/\s+/g, " ");

/** True when the saved alt text or long description is not the one the circuit's reader wrote. */
export function textWrittenByOwner(
  shortAlt: string,
  sections: LongDescriptionSections,
  description: CircuitDescription
): boolean {
  if (!sameText(shortAlt, description.short_alt)) return true;
  return (Object.keys(SECTION_FIELD) as LongDescriptionSectionKey[]).some((key) =>
    !sameText(sections[key].included ? sections[key].text : "", description[SECTION_FIELD[key]])
  );
}
