import { describe, expect, it } from "vitest";
import {
  ALL_TYPES,
  DIAGRAM_TYPES,
  diagramTypeLabel,
  isFixedShape,
  SWITCHABLE_TYPES,
  isCircuit,
  isDataStructure,
  normalizeDiagramType,
  supportsImageUpload,
  supportsTextEditing,
} from "./diagramTypes";
import { viewsForType } from "./views";
import { normalizeSharing, SHARING_OPTIONS } from "../lib/sharing";

describe("figure types", () => {
  it("falls back to flowchart for anything unknown or missing", () => {
    expect(normalizeDiagramType(undefined)).toBe("flowchart");
    expect(normalizeDiagramType("unknown")).toBe("flowchart");
    expect(normalizeDiagramType("BT")).toBe("bt");
  });

  it("allows figure upload only for node-and-arrow types and circuits", () => {
    const allowed = DIAGRAM_TYPES.filter((t) => supportsImageUpload(t.value)).map((t) => t.value);
    expect(allowed.sort()).toEqual(["bt", "circuit", "flowchart", "ll", "tree"]);
    expect(supportsImageUpload("arr")).toBe(false);
    expect(supportsImageUpload("2arr")).toBe(false);
  });

  it("knows circuits, and never treats one as a data structure", () => {
    expect(normalizeDiagramType("circuit")).toBe("circuit");
    expect(isCircuit("circuit")).toBe(true);
    expect(isDataStructure("circuit")).toBe(false);
    expect(isDataStructure("flowchart")).toBe(false);
    expect(DIAGRAM_TYPES.filter((t) => isDataStructure(t.value)).map((t) => t.value)).toEqual([
      "tree",
      "bt",
      "ll",
      "arr",
      "2arr",
    ]);
    expect(supportsTextEditing("circuit")).toBe(false);
    expect(supportsTextEditing("tree")).toBe(true);
  });

  it("does not let a figure be switched into or out of a circuit", () => {
    expect(SWITCHABLE_TYPES.map((t) => t.value)).not.toContain("circuit");
    expect(SWITCHABLE_TYPES).toHaveLength(DIAGRAM_TYPES.length - 1);
  });

  it("keeps the existing views for the existing types", () => {
    // One order for every kind: navigable first, then the words, then the table; print views last.
    expect(viewsForType("flowchart", false).map((v) => v.value)).toEqual([
      "navigable",
      "alt",
      "summary",
      "table",
      "tactile",
      "braille",
    ]);
    expect(viewsForType("flowchart", false).filter((v) => v.print).map((v) => v.value)).toEqual(["tactile", "braille"]);
    expect(viewsForType("tree", true)[0].value).toBe("navigable");
  });

  it("gives circuits their own views, with a state table and timing run when they have a clock", () => {
    expect(viewsForType("circuit", false).map((v) => v.value)).toEqual([
      "navigable",
      "alt",
      "summary",
      "connections",
      "table",
      "tactile",
      "latex",
      "braille",
    ]);
    const clocked = viewsForType("circuit", false, { sequential: true, timing: true });
    expect(clocked.find((v) => v.value === "table")?.label).toBe("State table");
    expect(clocked.map((v) => v.value)).toContain("timing");
  });
});

describe("sharing", () => {
  it("defaults to the most private setting for unknown values", () => {
    expect(normalizeSharing(undefined)).toBe("private");
    expect(normalizeSharing("everyone")).toBe("private");
    expect(normalizeSharing("link")).toBe("link");
  });

  it("offers exactly public, link, private, with plain-language labels", () => {
    expect(SHARING_OPTIONS.map((o) => o.value)).toEqual(["public", "link", "private"]);
    expect(SHARING_OPTIONS.map((o) => o.label)).toEqual(["Public", "Anyone with the link", "Only me"]);
  });
});

describe("chart and described figures", () => {
  it("knows both types, and never treats either as a data structure or a flowchart", () => {
    expect(normalizeDiagramType("chart")).toBe("chart");
    expect(normalizeDiagramType("described")).toBe("described");
    expect(diagramTypeLabel("chart")).toBe("Chart");
    expect(diagramTypeLabel("described")).toBe("Described figure");
    expect(isDataStructure("chart")).toBe(false);
    expect(isDataStructure("described")).toBe(false);
    expect(isFixedShape("chart")).toBe(true);
    expect(isFixedShape("described")).toBe(true);
    expect(isFixedShape("flowchart")).toBe(false);
  });

  it("does not offer them in the figure editor's menus or let them be switched", () => {
    expect(DIAGRAM_TYPES.map((t) => t.value)).not.toContain("chart");
    expect(SWITCHABLE_TYPES.map((t) => t.value)).not.toContain("chart");
    expect(SWITCHABLE_TYPES.map((t) => t.value)).not.toContain("described");
    expect(ALL_TYPES.map((t) => t.value)).toEqual(expect.arrayContaining(["chart", "described"]));
    expect(supportsImageUpload("chart")).toBe(false);
    expect(supportsTextEditing("described")).toBe(false);
  });

  it("gives a chart its data, image, outline and sound, and a described figure only its words", () => {
    expect(viewsForType("chart", false).map((v) => v.value)).toEqual([
      "navigable", "alt", "summary", "table", "visual", "sound",
    ]);
    expect(viewsForType("described", false).map((v) => v.value)).toEqual(["alt", "summary"]);
  });
});
