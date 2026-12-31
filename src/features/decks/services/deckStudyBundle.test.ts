import { describe, expect, it, vi } from "vitest";
import * as api from "../../../lib/api";
import {
  buildDeckStudyLatex,
  buildDeckStudyMarkdown,
  buildDeckStudyWordHtml,
  fetchDeckBundleFigures,
  type BundledFigure,
} from "./deckStudyBundle";

const SAMPLE_FIGURES: BundledFigure[] = [
  {
    page: 2,
    title: "Binary Search Loop",
    kind: "flowchart",
    publicSlug: "bs-loop",
    shortAlt: "Loop dividing search range in half.",
    summary: "Starts at low=0 and high=n-1.",
    flowchartType: "flowchart",
    data: {
      nodes: [
        { id: "A", label: "Init", shape: "rectangle", coordinates: [[0, 0], [80, 40]] },
        { id: "B", label: "Mid", shape: "rectangle", coordinates: [[0, 80], [80, 120]] },
      ],
      edges: [{ id: "e1", source: "A", destination: "B" }],
    },
    notes: [{ note_id: "n1", target_key: "node:B", target_label: "Node: Mid", body: "Avoid integer overflow" }],
  },
];

describe("deckStudyBundle", () => {
  it("builds Markdown study bundle with slide heading, source block, and notes", () => {
    const md = buildDeckStudyMarkdown("Lecture 4", SAMPLE_FIGURES);
    expect(md).toContain("# Lecture 4 — Study Bundle");
    expect(md).toContain("## Slide 2");
    expect(md).toContain("### Binary Search Loop");
    expect(md).toContain("```mermaid");
    expect(md).toContain("**Node: Mid:** Avoid integer overflow");
  });

  it("builds Word (.doc) study packet", () => {
    const html = buildDeckStudyWordHtml("Lecture 4", SAMPLE_FIGURES);
    expect(html).toContain("xmlns:w=");
    expect(html).toContain("<h2>Slide 2</h2>");
    expect(html).toContain("Avoid integer overflow");
  });

  it("builds LaTeX (.tex) study packet", () => {
    const tex = buildDeckStudyLatex("Lecture 4", SAMPLE_FIGURES);
    expect(tex).toContain("\\subsection*{Slide 2}");
    expect(tex).toContain("\\textbf{Node: Mid:} Avoid integer overflow");
  });

  it("reports failed figure fetches instead of silently producing empty entries", async () => {
    const spy = vi.spyOn(api, "publicFetch").mockImplementation(async (path: string) => {
      if (path.includes("bad-slug")) throw new Error("500");
      return {
        title: "Good Figure",
        short_alt: "Good alt.",
        summary: "Good summary.",
        flowchart_type: "described",
        json_data: { nodes: [], edges: [] },
      };
    });
    const result = await fetchDeckBundleFigures(
      {
        title: "Lecture 4",
        slides: 2,
        updated_at: null,
        diagrams: [
          { diagram_id: "1", page: 1, kind: "described", title: "Good Figure", short_alt: "Good alt.", public_slug: "good-slug", image_endpoint: null },
          { diagram_id: "2", page: 2, kind: "circuit", title: "Broken Circuit", short_alt: "", public_slug: "bad-slug", image_endpoint: null },
        ],
      },
      false
    );
    spy.mockRestore();

    expect(result.figures).toHaveLength(1);
    expect(result.figures[0].title).toBe("Good Figure");
    expect(result.failedFigures).toEqual(["Broken Circuit"]);
  });
});
