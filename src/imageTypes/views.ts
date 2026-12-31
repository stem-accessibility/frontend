import type { DiagramType } from "./diagramTypes";
import { isDataStructure } from "./diagramTypes";

export type ViewId =
  | "summary"
  | "alt"
  | "table"
  | "navigable"
  | "tactile"
  | "braille"
  // Logic circuits only.
  | "connections"
  | "timing"
  | "latex"
  // Charts only.
  | "visual"
  | "sound";

/** `print` views (tactile, LaTeX, braille) are for printing and braille devices, so they sit in a closed fold. */
export type ViewOption = { value: ViewId; label: string; print?: boolean };

/**
 * The representations offered for a diagram, best first (the first is the default).
 *
 * Where our renderers and Arboretum's both produce a view, the choice is by type:
 *  - Navigable and Table: Arboretum's for data structures (a real ARIA tree, parent/child
 *    and row/column headers); ours for flowcharts, which need arrow-by-arrow walking.
 *  - Tactile: Arboretum's braille-labelled shapes when every label is short enough to be
 *    printed in braille; otherwise ours (numbered shapes with a key), which handles long text.
 *  - Summary and Alt text are text, so the same for every type.
 *  - Braille is a .brf file of the text (and the tactile key), so also the same for every type.
 *
 * One order for every kind: the navigable view first (when there is one), then the alt text and the long
 * description, then the tables and drawings. Tactile, LaTeX and braille are `print` views: for printing and
 * braille devices, so the page keeps them in a closed fold.
 */
export type CircuitViewOptions = {
  /** The circuit has a clock or stored state, so its table is a state table. */
  sequential?: boolean;
  /** A cycle-by-cycle timing run exists. */
  timing?: boolean;
};

export function viewsForType(
  type: DiagramType,
  brailleLabels: boolean,
  circuit: CircuitViewOptions = {}
): ViewOption[] {
  const tactile: ViewOption = {
    value: "tactile",
    label: isDataStructure(type) && brailleLabels ? "Tactile (braille labels)" : "Tactile",
    print: true,
  };
  const navigable: ViewOption = { value: "navigable", label: "Navigable" };
  const table: ViewOption = { value: "table", label: "Table" };
  const summary: ViewOption = { value: "summary", label: "Long description" };
  const alt: ViewOption = { value: "alt", label: "Alt text" };
  const braille: ViewOption = { value: "braille", label: "Braille (.brf)", print: true };

  // Circuits: the ways to walk the wiring, the words, the logic, and what to print or reuse.
  if (type === "circuit") {
    return [
      navigable,
      alt,
      summary,
      { value: "connections", label: "Connections" },
      { value: "table", label: circuit.sequential ? "State table" : "Truth table" },
      ...(circuit.timing ? [{ value: "timing", label: "Timing diagram" } as ViewOption] : []),
      tactile,
      { value: "latex", label: "LaTeX (CircuiTikZ)", print: true },
      braille,
    ];
  }

  // A chart is an outline to walk, its words, its data in a table, a drawn chart, and sound.
  if (type === "chart") {
    return [
      navigable,
      alt,
      summary,
      { value: "table", label: "Data table" },
      { value: "visual", label: "Visual chart" },
      { value: "sound", label: "Sound" },
    ];
  }

  // A described image has only its words.
  if (type === "described") return [alt, summary];

  return [navigable, alt, summary, table, tactile, braille];
}
