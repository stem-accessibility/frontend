/**
 * What kind of thing a diagram is. "flowchart" is the default (and what the image
 * pipeline produces). The data-structure types come from Arboretum
 * (https://github.com/ritesh-kanchi/Arboretum) and use its renderers and descriptions.
 * "circuit" is a digital logic circuit: read from a picture by the circuit pipeline, stored with
 * its netlist (see src/features/circuits/circuit.ts), and shown with its own views.
 * "chart" (a data table plus the settings that draw and play it) and "described" (a picture with only
 * alt text and a long description) are saved the same way but are not made in the diagram editor.
 */
export type DiagramType = "flowchart" | "tree" | "bt" | "ll" | "arr" | "2arr" | "circuit" | "chart" | "described";

export const DIAGRAM_TYPES: { value: DiagramType; label: string; hint: string }[] = [
  {
    value: "flowchart",
    label: "Flowchart",
    hint: "Steps and decisions connected by arrows.",
  },
  {
    value: "tree",
    label: "Tree",
    hint: "One root; every other node has exactly one parent.",
  },
  {
    value: "bt",
    label: "Binary tree",
    hint: "A tree where each node has at most two children (left, right).",
  },
  {
    value: "ll",
    label: "Linked list",
    hint: "Nodes in a single chain, each pointing to the next.",
  },
  {
    value: "arr",
    label: "Array",
    hint: "A row of values. Order is left to right.",
  },
  {
    value: "2arr",
    label: "2D array",
    hint: "A grid of values in rows and columns.",
  },
  {
    value: "circuit",
    label: "Logic circuit",
    hint: "Logic gates and blocks (multiplexers, adders, flip-flops) joined by wires. Starts from an image.",
  },
];

/** Types that are saved and shown but not offered in the diagram editor's menus. */
const FIXED_SHAPE_TYPE_LIST: { value: DiagramType; label: string; hint: string }[] = [
  {
    value: "chart",
    label: "Chart",
    hint: "Data in rows and columns, shown as a table, a visual chart, a navigable outline and sound.",
  },
  {
    value: "described",
    label: "Described figure",
    hint: "An image with a short alt text and a long description, such as a photograph or an illustration.",
  },
];

/** Every type a saved image can have, for labels and filters. */
export const ALL_TYPES = [...DIAGRAM_TYPES, ...FIXED_SHAPE_TYPE_LIST];

const VALID = new Set<string>(ALL_TYPES.map((t) => t.value));

/** Anything unknown or missing (including older saved diagrams) is a flowchart. */
export function normalizeDiagramType(raw?: string | null): DiagramType {
  const v = (raw ?? "").toLowerCase();
  return VALID.has(v) ? (v as DiagramType) : "flowchart";
}

export function diagramTypeLabel(type: DiagramType): string {
  return ALL_TYPES.find((t) => t.value === type)?.label ?? "Flowchart";
}

/**
 * Uploaded pictures are read into nodes and arrows, so only types that are drawn that way can start
 * from an image. Arrays and 2D arrays are grids of values with no arrows; write those as text.
 * Circuits are read by their own pipeline (`/jobs/process-circuit`).
 */
export const supportsImageUpload = (type: DiagramType) =>
  type === "flowchart" || type === "tree" || type === "bt" || type === "ll" || type === "circuit";

/** Circuits start only from a picture: there is no Markdown or visual editor for them. */
export const supportsTextEditing = (type: DiagramType) => !isFixedShape(type);

const DATA_STRUCTURES = new Set<DiagramType>(["tree", "bt", "ll", "arr", "2arr"]);
/** The Arboretum types. Listed, not "anything but a flowchart", so circuits are never treated as one. */
export const isDataStructure = (type: DiagramType): type is "tree" | "bt" | "ll" | "arr" | "2arr" =>
  DATA_STRUCTURES.has(type);
export const isTreeType = (type: DiagramType) => type === "tree" || type === "bt";
export const isArrayType = (type: DiagramType) => type === "arr" || type === "2arr";
export const isCircuit = (type: DiagramType) => type === "circuit";
/** Chart, described and circuit rows keep their own shape of data, so the diagram editor can't open them. */
export const isFixedShape = (type: DiagramType) => type === "circuit" || type === "chart" || type === "described";
export const isChartType = (type: DiagramType) => type === "chart";
export const isDescribedType = (type: DiagramType) => type === "described";

/**
 * The types an existing image can be switched to in the editor. A circuit, chart or described
 * image's saved data has a different shape, so nothing can become one and none can become anything else.
 */
export const SWITCHABLE_TYPES = DIAGRAM_TYPES.filter((t) => !isFixedShape(t.value));
