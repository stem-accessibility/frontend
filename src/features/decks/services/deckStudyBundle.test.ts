import { describe, expect, it, vi } from "vitest";
import * as api from "../../../lib/api";
import {
  buildDeckStudyFiles,
  buildDeckStudyLatex,
  bundleSourceFiles,
  deckBundleFileName,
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

  it("the download is a .zip: the document, and each figure's own source files in a folder of their own", () => {
    const circuit: BundledFigure = {
      page: 3,
      title: "Half adder",
      kind: "circuit",
      publicSlug: "ha",
      shortAlt: "A half adder.",
      summary: "Two gates.",
      flowchartType: "circuit",
      data: { nodes: [], edges: [] },
      notes: [],
    };
    const chart: BundledFigure = {
      page: 4,
      title: "Scores",
      kind: "chart",
      publicSlug: "sc",
      shortAlt: "Scores by student.",
      summary: "Ada 95, Grace 98.",
      flowchartType: "chart",
      data: {
        dataset: { name: "scores.csv", columns: ["Student", "Score"], rows: [{ Student: "Ada", Score: 95 }] },
        config: { chartType: "bar", xField: "Student", yField: "Score" },
      } as never,
      notes: [],
    };
    const figures = [...SAMPLE_FIGURES, chart, circuit];
    expect(deckBundleFileName("Lecture 4", "md")).toBe("lecture-4-study-bundle.zip");

    const names = buildDeckStudyFiles("md", "Lecture 4", figures).map((f) => f.name);
    expect(names[0]).toBe("lecture-4-study-bundle.md");
    // Flowchart: Mermaid and JSON. Chart: its table (CSV) and chart JSON. Each under its own folder.
    expect(names.some((n) => /^sources\/01-slide-2-binary-search-loop\/.+\.mmd$/.test(n))).toBe(true);
    expect(names.some((n) => /^sources\/02-slide-4-scores\/.+\.csv$/.test(n))).toBe(true);
    expect(names.some((n) => /^sources\/02-slide-4-scores\/.+\.json$/.test(n))).toBe(true);
    // Never the long description again, and never a file outside the figure's own folder.
    expect(names.some((n) => /description/.test(n))).toBe(false);
    expect(names.slice(1).every((n) => /^sources\/\d\d-slide-\d+-[^/]+\/[^/]+$/.test(n))).toBe(true);
    expect(new Set(names).size).toBe(names.length);

    // Every format's document names its source files.
    const files = bundleSourceFiles(figures).get(figures[0])!;
    expect(files.length).toBeGreaterThan(0);
    const md = buildDeckStudyFiles("md", "Lecture 4", figures)[0].data as string;
    const doc = buildDeckStudyFiles("doc", "Lecture 4", figures)[0].data as string;
    const tex = buildDeckStudyFiles("tex", "Lecture 4", figures)[0].data as string;
    for (const f of files) {
      expect(md).toContain(f.path);
      expect(doc).toContain(f.path);
    }
    expect(tex).toContain("Source files.");
    expect(tex).toContain("\\texttt{");
  });

  it("leaves the notes out of every format when 'Include my notes' is off, and the sources when 'Include source files' is off", () => {
    const text = (fmt: "md" | "doc" | "tex", opts = {}) => buildDeckStudyFiles(fmt, "Lecture 4", SAMPLE_FIGURES, opts)[0].data as string;
    for (const fmt of ["md", "doc", "tex"] as const) {
      expect(text(fmt)).toContain("Avoid integer overflow");
      expect(text(fmt, { includeNotes: false })).not.toContain("Avoid integer overflow");
      expect(text(fmt, { includeNotes: false })).toContain("Loop dividing search range in half.");
      expect(text(fmt, { includeSources: false })).not.toMatch(/Source files/);
    }
    // Without sources the download holds the document alone, and Markdown shows no inline source either.
    expect(buildDeckStudyFiles("md", "Lecture 4", SAMPLE_FIGURES, { includeSources: false }).map((f) => f.name)).toEqual([
      "lecture-4-study-bundle.md",
    ]);
    expect(text("md", { includeSources: false })).not.toContain("```");
    expect(text("md")).toContain("```");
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
