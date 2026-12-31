// Build downloadable lecture study bundles (.md, .doc, .tex) from a shared lecture deck (/d/<slug>),
// combining every confirmed figure's descriptions, editable source, and the student's private notes.
// Works without signing in (reads localStorage notes when signed out, API notes when signed in).

import { apiFetch, publicFetch } from "../../../lib/api";
import type { FlowchartData } from "../../../types/types";
import type { ZipFile } from "../../../lib/zip";
import { buildSourceDownloads } from "../../../components/exports/sourceExport";
import { escapeLatex } from "../../../components/exports/turnInExport";
import { fileNameBase, markdownToBasicHtml } from "../../../components/exports/export-utils";
import type { StudentNoteItem } from "../../notes/StudentNotesPanel";
import type { PublicDeck } from "./lectureDecks";
import { kindLabel } from "./figureKinds";

export type BundledFigure = {
  page: number;
  title: string;
  kind: string;
  publicSlug: string;
  shortAlt: string;
  summary: string;
  flowchartType: string;
  data: FlowchartData;
  notes: StudentNoteItem[];
};

type PublicFigurePayload = {
  title?: string | null;
  short_alt?: string | null;
  summary?: string | null;
  flowchart_type?: string | null;
  json_data?: FlowchartData;
};

function readLocalNotes(slug: string): StudentNoteItem[] {
  try {
    const raw = localStorage.getItem(`stem-access:notes:${slug}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export type DeckBundleFetchResult = {
  figures: BundledFigure[];
  failedFigures: string[];
  notesLoadFailed: boolean;
};

export async function fetchDeckBundleFigures(
  deck: PublicDeck,
  signedIn: boolean,
  includeNotes = true
): Promise<DeckBundleFetchResult> {
  const failedFigures: string[] = [];
  let notesLoadFailed = false;

  const settled = await Promise.all(
    deck.diagrams.map(async (d): Promise<BundledFigure | null> => {
      const fallbackName = (d.title || `${kindLabel(d.kind)} on slide ${d.page}`).trim();
      let payload: PublicFigurePayload;
      try {
        payload = await publicFetch<PublicFigurePayload>(`/p/${encodeURIComponent(d.public_slug)}`);
      } catch {
        failedFigures.push(fallbackName);
        return null;
      }

      let notes: StudentNoteItem[] = [];
      if (!includeNotes) {
        notes = [];
      } else if (signedIn) {
        try {
          const res = await apiFetch<{ notes?: StudentNoteItem[] }>(`/p/${encodeURIComponent(d.public_slug)}/notes`);
          notes = Array.isArray(res?.notes) ? res.notes : [];
        } catch {
          notesLoadFailed = true;
          notes = [];
        }
      } else {
        notes = readLocalNotes(d.public_slug);
      }

      return {
        page: d.page,
        title: (payload?.title || fallbackName).trim(),
        kind: d.kind,
        publicSlug: d.public_slug,
        shortAlt: (payload?.short_alt || d.short_alt || "").trim(),
        summary: (payload?.summary || "").trim(),
        flowchartType: payload?.flowchart_type || d.kind,
        data: payload?.json_data ?? { nodes: [], edges: [] },
        notes,
      };
    })
  );

  const figures = settled.filter((f): f is BundledFigure => f !== null);
  return { figures, failedFigures, notesLoadFailed };
}

function groupBySlide(figures: BundledFigure[]): Map<number, BundledFigure[]> {
  const map = new Map<number, BundledFigure[]>();
  for (const f of figures) {
    map.set(f.page, [...(map.get(f.page) ?? []), f]);
  }
  return map;
}

/** What goes in a study bundle. Everything is in by default. */
export type BundleOptions = {
  /** The student's own notes under each figure. */
  includeNotes?: boolean;
  /** The figures' source files: in the sources folder, listed in the document, and the first one shown inline. */
  includeSources?: boolean;
};

/** One source file of a figure in the bundle's `sources/` folder. */
export type BundleSourceFile = { path: string; label: string; content: string };

/**
 * The real source of every figure, as separate files: Mermaid, CircuiTikZ, the netlist, data tables, a
 * chart's JSON and so on, whatever that kind of figure can give. Each figure gets its own folder.
 * (The long description is already in the document, so it is not repeated as a file.)
 */
export function bundleSourceFiles(figures: BundledFigure[]): Map<BundledFigure, BundleSourceFile[]> {
  const out = new Map<BundledFigure, BundleSourceFile[]>();
  figures.forEach((f, i) => {
    const folder = `sources/${String(i + 1).padStart(2, "0")}-slide-${f.page}-${fileNameBase(f.title, "figure")}`;
    const options = buildSourceDownloads({
      type: f.flowchartType,
      data: f.data,
      title: f.title,
      shortAlt: f.shortAlt,
      summary: f.summary,
    }).filter((o) => o.id !== "description-md");
    out.set(
      f,
      options.map((o) => ({ path: `${folder}/${o.filename}`, label: o.label, content: o.content }))
    );
  });
  return out;
}

/** The files of a study bundle download: the document in the chosen format, and the sources folder. */
export function buildDeckStudyFiles(
  format: "md" | "doc" | "tex",
  deckTitle: string,
  figures: BundledFigure[],
  opts: BundleOptions = {}
): ZipFile[] {
  const doc =
    format === "md"
      ? buildDeckStudyMarkdown(deckTitle, figures, opts)
      : format === "doc"
        ? buildDeckStudyWordHtml(deckTitle, figures, opts)
        : buildDeckStudyLatex(deckTitle, figures, opts);
  const sources = opts.includeSources === false ? [] : [...bundleSourceFiles(figures).values()].flat();
  return [
    { name: deckBundleFileName(deckTitle, format, "document"), data: doc },
    ...sources.map((s) => ({ name: s.path, data: s.content })),
  ];
}

export function buildDeckStudyMarkdown(deckTitle: string, figures: BundledFigure[], opts: BundleOptions = {}): string {
  const withNotes = opts.includeNotes !== false;
  const withSources = opts.includeSources !== false;
  const lines: string[] = [`# ${deckTitle} — Study Bundle`, ""];
  const bySlide = groupBySlide(figures);

  for (const [page, list] of bySlide.entries()) {
    lines.push(`## Slide ${page}`, "");
    for (const f of list) {
      lines.push(`### ${f.title} (${kindLabel(f.kind)})`, "");
      if (f.shortAlt) lines.push(`**Alt text:** ${f.shortAlt}`, "");
      if (f.summary) lines.push(f.summary, "");

      const sources = buildSourceDownloads({
        type: f.flowchartType,
        data: f.data,
        title: f.title,
        shortAlt: f.shortAlt,
        summary: f.summary,
      });
      const primary = sources.find((s) => s.id !== "description-md");
      if (primary && withSources) {
        const lang = primary.filename.endsWith(".mmd")
          ? "mermaid"
          : primary.filename.endsWith(".csv")
            ? "csv"
            : primary.filename.endsWith(".tex")
              ? "latex"
              : "json";
        lines.push(`#### Editable source (${primary.label})`, "", "```" + lang, primary.content.trim(), "```", "");
      }
      const files = withSources ? bundleSourceFiles(figures).get(f) ?? [] : [];
      if (files.length > 0) {
        lines.push("#### Source files", "", ...files.map((x) => `- \`${x.path}\` (${x.label})`), "");
      }

      if (withNotes && f.notes.length > 0) {
        lines.push("#### My study notes", "");
        for (const n of f.notes) {
          const scope = n.target_label ? `**${n.target_label}:** ` : "";
          lines.push(`- ${scope}${n.body}`);
        }
        lines.push("");
      }
    }
  }
  return lines.join("\n").trimEnd() + "\n";
}

function escapeHtml(s: string): string {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function buildDeckStudyWordHtml(deckTitle: string, figures: BundledFigure[], opts: BundleOptions = {}): string {
  const withNotes = opts.includeNotes !== false;
  const withSources = opts.includeSources !== false;
  const bySlide = groupBySlide(figures);
  const body: string[] = [];

  for (const [page, list] of bySlide.entries()) {
    body.push(`<h2>Slide ${page}</h2>`);
    for (const f of list) {
      body.push(`<h3>${escapeHtml(f.title)} (${escapeHtml(kindLabel(f.kind))})</h3>`);
      if (f.shortAlt) body.push(`<p><strong>Alt text:</strong> ${escapeHtml(f.shortAlt)}</p>`);
      if (f.summary) body.push(markdownToBasicHtml(f.summary));
      const files = withSources ? bundleSourceFiles(figures).get(f) ?? [] : [];
      if (files.length > 0) {
        body.push(
          `<h4>Source files</h4><ul>${files.map((x) => `<li>${escapeHtml(x.path)} (${escapeHtml(x.label)})</li>`).join("")}</ul>`
        );
      }
      if (withNotes && f.notes.length > 0) {
        const items = f.notes
          .map((n) => {
            const scope = n.target_label ? `<strong>${escapeHtml(n.target_label)}:</strong> ` : "";
            return `<li>${scope}${escapeHtml(n.body)}</li>`;
          })
          .join("\n");
        body.push(`<h4>My study notes</h4><ul>${items}</ul>`);
      }
    }
  }

  return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(deckTitle)} — Study Bundle</title>
  <style>
    body { font-family: Calibri, Arial, sans-serif; line-height: 1.5; color: #111; }
    h1 { font-size: 18pt; }
    h2 { font-size: 14pt; margin-top: 16pt; border-bottom: 1px solid #ccc; }
    h3 { font-size: 12pt; margin-top: 12pt; }
  </style>
</head>
<body>
  <h1>${escapeHtml(deckTitle)} — Study Bundle</h1>
  ${body.join("\n  ")}
</body>
</html>`;
}

export function buildDeckStudyLatex(deckTitle: string, figures: BundledFigure[], opts: BundleOptions = {}): string {
  const withNotes = opts.includeNotes !== false;
  const withSources = opts.includeSources !== false;
  const bySlide = groupBySlide(figures);
  const body: string[] = [`\\section*{${escapeLatex(deckTitle)} --- Study Bundle}`];

  for (const [page, list] of bySlide.entries()) {
    body.push(`\\subsection*{Slide ${page}}`);
    for (const f of list) {
      body.push(`\\subsubsection*{${escapeLatex(f.title)} (${escapeLatex(kindLabel(f.kind))})}`);
      if (f.shortAlt) body.push(`\\paragraph{Alt text.} ${escapeLatex(f.shortAlt)}`);
      if (f.summary) body.push(escapeLatex(f.summary));
      const files = withSources ? bundleSourceFiles(figures).get(f) ?? [] : [];
      if (files.length > 0) {
        const items = files.map((x) => `  \\item \\texttt{${escapeLatex(x.path)}} (${escapeLatex(x.label)})`).join("\n");
        body.push(`\\paragraph{Source files.}\n\\begin{itemize}\n${items}\n\\end{itemize}`);
      }
      if (withNotes && f.notes.length > 0) {
        const items = f.notes
          .map((n) => {
            const scope = n.target_label ? `\\textbf{${escapeLatex(n.target_label)}:} ` : "";
            return `  \\item ${scope}${escapeLatex(n.body)}`;
          })
          .join("\n");
        body.push(`\\paragraph{Study notes.}\n\\begin{itemize}\n${items}\n\\end{itemize}`);
      }
    }
  }

  return `\\DocumentMetadata{
  lang = en,
  tagging = on,
  pdfstandard = ua-2,
}
\\documentclass{article}
\\usepackage{hyperref}

\\begin{document}

${body.join("\n\n")}

\\end{document}
`;
}

export function deckBundleFileName(deckTitle: string, ext: "md" | "doc" | "tex", as: "document" | "download" = "download"): string {
  const base = `${fileNameBase(deckTitle, "lecture-deck")}-study-bundle`;
  // The download is a .zip (the document and its source files); inside it, the document keeps its own extension.
  return as === "download" ? `${base}.zip` : `${base}.${ext}`;
}
