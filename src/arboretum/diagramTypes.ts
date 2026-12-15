/**
 * What kind of thing a diagram is. "flowchart" is the default (and what the image
 * pipeline produces). The data-structure types come from Arboretum
 * (https://github.com/ritesh-kanchi/Arboretum) and use its renderers and descriptions.
 * "circuit" is a digital logic circuit: read from a picture by the circuit pipeline, stored with
 * its netlist (see src/types/circuit.ts), and shown with its own views.
 */
export type DiagramType = "flowchart" | "tree" | "bt" | "ll" | "arr" | "2arr" | "circuit";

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
    hint: "Logic gates and blocks (multiplexers, adders, flip-flops) joined by wires. Starts from a picture.",
  },
];

const VALID = new Set<string>(DIAGRAM_TYPES.map((t) => t.value));

/** Anything unknown or missing (including older saved diagrams) is a flowchart. */
export function normalizeDiagramType(raw?: string | null): DiagramType {
  const v = (raw ?? "").toLowerCase();
  return VALID.has(v) ? (v as DiagramType) : "flowchart";
}

export function diagramTypeLabel(type: DiagramType): string {
  return DIAGRAM_TYPES.find((t) => t.value === type)?.label ?? "Flowchart";
}

/**
 * Uploaded pictures are read into nodes and arrows, so only types that are drawn that way can start
 * from an image. Arrays and 2D arrays are grids of values with no arrows; write those as text.
 * Circuits are read by their own pipeline (`/jobs/process-circuit`).
 */
export const supportsImageUpload = (type: DiagramType) =>
  type === "flowchart" || type === "tree" || type === "bt" || type === "ll" || type === "circuit";

/** Circuits start only from a picture: there is no Markdown or visual editor for them. */
export const supportsTextEditing = (type: DiagramType) => type !== "circuit";

const DATA_STRUCTURES = new Set<DiagramType>(["tree", "bt", "ll", "arr", "2arr"]);
/** The Arboretum types. Listed, not "anything but a flowchart", so circuits are never treated as one. */
export const isDataStructure = (type: DiagramType) => DATA_STRUCTURES.has(type);
export const isTreeType = (type: DiagramType) => type === "tree" || type === "bt";
export const isArrayType = (type: DiagramType) => type === "arr" || type === "2arr";
export const isCircuit = (type: DiagramType) => type === "circuit";

/**
 * The types an existing image can be switched to in the editor. A circuit's saved data has a
 * different shape, so nothing can become a circuit and a circuit can't become anything else.
 */
export const SWITCHABLE_TYPES = DIAGRAM_TYPES.filter((t) => t.value !== "circuit");
