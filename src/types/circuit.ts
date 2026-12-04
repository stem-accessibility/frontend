// A logic circuit as the backend stores it in a STEM image's json_data.circuit
// (backend/circuits/schemas.py and backend/circuits/storage.py). The server rebuilds every field
// but the netlist and the description from the netlist on each save, so the browser only ever
// edits those two.

export type GateType =
  | "AND" | "OR" | "NOT" | "NAND" | "NOR" | "XOR" | "XNOR" | "BUF"
  | "MUX" | "DEMUX" | "DECODER" | "ENCODER" | "HALFADDER" | "FULLADDER" | "ADDER"
  | "DFF" | "JKFF" | "TFF" | "SRLATCH" | "DLATCH" | "REG" | "COUNTER" | "SHIFTREG";

export type Gate = {
  id: string;
  type: GateType;
  inputs: string[];
  pins?: string[] | null;
  label?: string | null;
  width?: number | null;
};

export type CircuitOutput = { name: string; source: string };

export type Netlist = {
  is_logic_circuit: boolean;
  title?: string | null;
  inputs: string[];
  gates: Gate[];
  outputs: CircuitOutput[];
  source_style: "printed" | "hand_drawn" | "slide_photo" | "unknown";
  confidence: number;
  notes: string[];
};

export type IRNode = {
  id: string;
  role: "input" | "gate" | "output";
  label: string;
  gate_type?: GateType | null;
  gate_label?: string | null;
  type_name?: string | null;
  in_pins: string[];
  out_pins: string[];
  sequential: boolean;
  width: number;
  level: number;
  x: number;
  y: number;
};

export type IREdge = {
  id: string;
  source: string;
  target: string;
  pin?: number | null;
  pin_name?: string | null;
  source_pin?: string | null;
  feedback: boolean;
};

export type CircuitIR = {
  version: number;
  kind: "logic_circuit";
  title?: string | null;
  nodes: IRNode[];
  edges: IREdge[];
};

export type ValidationReport = { errors: string[]; warnings: string[] };

export type OutputExpression = { name: string; text: string; latex: string };

export type TruthTable = { columns: string[]; input_count: number; rows: number[][] };

export type TimingDiagram = {
  columns: string[];
  groups: ("cycle" | "input" | "state" | "output")[];
  rows: number[][];
  note: string;
};

export type LogicAnalysis = {
  expressions: OutputExpression[];
  truth_table: TruthTable | null;
  truth_table_omitted_reason?: string | null;
  sequential: boolean;
  next_state: OutputExpression[];
  state_names: string[];
  timing?: TimingDiagram | null;
};

export type LatexResult = { document: string; environment: string };

export type RenderResult = {
  available: boolean;
  engine?: string | null;
  svg_base64?: string | null;
  pdf_base64?: string | null;
  png_base64?: string | null;
  error?: string | null;
};

export type TactileResult = {
  schematic_svg: string | null;
  key_svg: string | null;
  violations: string[];
  extensions: string[];
  /** The key page's rows as print text (older saves may not have it). */
  key?: string[];
};

export type CircuitDescription = {
  summary: string;
  purpose: string;
  structure: string;
  key_components: string;
  traversal: string;
  main_takeaway: string;
  short_alt: string;
};

export type ConvertMeta = {
  provider: string;
  model: string;
  extraction_attempts: number;
  description_fallback: boolean;
  timings_ms: Record<string, number>;
  edited?: "json" | "prompt" | null;
};

export type CircuitData = {
  version: number;
  netlist: Netlist;
  ir: CircuitIR;
  validation: ValidationReport;
  logic: LogicAnalysis;
  latex: LatexResult;
  tactile: TactileResult;
  render: RenderResult;
  description: CircuitDescription;
  meta: ConvertMeta;
};

/** What the circuit jobs return: the STEM image fields the create page and the editor fill in. */
export type CircuitResult = {
  json_data: { nodes: unknown[]; edges: unknown[]; circuit: CircuitData };
  title: string;
  short_alt: string;
  /** The long description as Markdown sections, like every STEM image's summary. */
  summary: string;
  long_description_sections: Record<string, { text: string; included: boolean }>;
  warnings: string[];
  flowchart_id?: string | null;
};

/** GET /circuits/options: what circuit reading can do on this deployment. */
export type CircuitOptions = {
  available: boolean;
  model: string | null;
  render: boolean;
  types: GateType[];
  max_image_bytes: number;
};
