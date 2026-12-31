// The kinds of figure a box can be (the backend's src/figures/figure_kinds.py), in words for the person.
export const FIGURE_KINDS: { value: string; label: string }[] = [
  { value: "circuit", label: "Logic circuit" },
  { value: "flowchart", label: "Flowchart" },
  { value: "tree", label: "Tree" },
  { value: "bt", label: "Binary tree" },
  { value: "ll", label: "Linked list" },
  { value: "chart", label: "Chart" },
  { value: "table", label: "Table" },
  { value: "equation", label: "Equation" },
  { value: "other_diagram", label: "Other diagram" },
  { value: "illustration", label: "Illustration" },
  { value: "photograph", label: "Photograph" },
  { value: "decorative", label: "Decorative" },
];

export const kindLabel = (kind: string): string => FIGURE_KINDS.find((k) => k.value === kind)?.label ?? kind;

/** Only circuits are read and confirmed so far; the other kinds come later. */
export const isReadable = (kind: string): boolean => kind === "circuit";

/** Read into shapes and links by the same reader as the Upload page. */
export const isStructured = (kind: string): boolean => ["flowchart", "tree", "bt", "ll"].includes(kind);

/** Read into data by a model and then described: shapes and links, or a chart's table. */
export const isReadIntoData = (kind: string): boolean => isStructured(kind) || kind === "chart";

/** Described, not read: pictures, tables, equations and other diagrams get alt text and a long description. */
export const isDescribed = (kind: string): boolean =>
  ["table", "equation", "other_diagram", "illustration", "photograph"].includes(kind);
