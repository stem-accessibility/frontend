// Homework turn-in exports: accessible Microsoft Word (.doc) and LaTeX (.tex) documents
// containing the figure (visual/table/CircuiTikZ), alt text, long description, and optional notes.
// Works completely client-side so students can download without signing in.

import { normalizeDiagramType } from "../../imageTypes/diagramTypes";
import type { FlowchartData } from "../../types/types";
import { circuitOf } from "../../features/circuits/circuitData";
import { jsonToMermaid } from "../../services/utils";
import {
  buildDiagramVisualForExport,
  fileNameBase,
  markdownToBasicHtml,
  sanitizeSvgForAccessibleUse,
} from "./export-utils";
import type { StudentNoteItem } from "../../features/notes/StudentNotesPanel";

export type TurnInArgs = {
  type?: string | null;
  data: FlowchartData;
  title?: string | null;
  shortAlt?: string | null;
  summary?: string | null;
  imageDataUrl?: string | null;
  notes?: StudentNoteItem[];
};

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

const LATEX_ESCAPES: Record<string, string> = {
  "\\": "\\textbackslash{}",
  "{": "\\{",
  "}": "\\}",
  "$": "\\$",
  "&": "\\&",
  "#": "\\#",
  "_": "\\_",
  "%": "\\%",
  "^": "\\textasciicircum{}",
  "~": "\\textasciitilde{}",
};

export function escapeLatex(value: string): string {
  return value
    .replace(/\r\n?|\u2028|\u2029/g, " ")
    // eslint-disable-next-line no-control-regex
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, "")
    .replace(/[\\{}$&#_%^~]/g, (ch) => LATEX_ESCAPES[ch] ?? ch);
}

/** Escape arbitrary text for safe inclusion inside a single-line LaTeX key=value option like alt={...}. */
export function escapeLatexAlt(value: string): string {
  return escapeLatex(value).replace(/\n+/g, " ").replace(/\s+/g, " ").trim();
}

/** Attach the LuaLaTeX PDF/UA-2 `alt={...}` option to a circuitikz/tikzpicture environment. */
function injectTikzAlt(environment: string, altText: string): string {
  const safeAlt = escapeLatexAlt(altText);
  if (!safeAlt) return environment;
  // Existing options: \begin{circuitikz}[...] or \begin{tikzpicture}[...]
  const withOpts = /^(\\begin\{(?:circuitikz|tikzpicture)\}\s*\[)([^\]]*)(\])/;
  if (withOpts.test(environment)) {
    return environment.replace(withOpts, (_, open, opts, close) => {
      const trimmed = opts.trim();
      return trimmed ? `${open}${trimmed}, alt={${safeAlt}}${close}` : `${open}alt={${safeAlt}}${close}`;
    });
  }
  // No options yet: \begin{circuitikz} or \begin{tikzpicture}
  const noOpts = /^(\\begin\{(?:circuitikz|tikzpicture)\})/;
  if (noOpts.test(environment)) {
    return environment.replace(noOpts, `$1[alt={${safeAlt}}]`);
  }
  return environment;
}

function htmlTable(caption: string, headers: string[], rows: string[][]): string {
  const ths = headers.map((h) => `<th scope="col">${escapeHtml(h)}</th>`).join("");
  const trs = rows
    .map((r) => `<tr>${r.map((c) => `<td>${escapeHtml(c)}</td>`).join("")}</tr>`)
    .join("\n");
  return `<table>
  <caption>${escapeHtml(caption)}</caption>
  <thead><tr>${ths}</tr></thead>
  <tbody>
${trs}
  </tbody>
</table>`;
}

function latexTable(caption: string, headers: string[], rows: string[][]): string {
  const colSpec = headers.map(() => "l").join(" ");
  const headerLine = headers.map((h) => `\\textbf{${escapeLatex(h)}}`).join(" & ") + " \\\\";
  const bodyLines = rows
    .map((r) => r.map((c) => escapeLatex(c)).join(" & ") + " \\\\")
    .join("\n");
  return `\\begin{table}[h]
\\centering
\\caption{${escapeLatex(caption)}}
\\begin{tabular}{${colSpec}}
\\toprule
${headerLine}
\\midrule
${bodyLines}
\\bottomrule
\\end{tabular}
\\end{table}`;
}

function markdownToLatex(markdown: string): string {
  const lines = markdown.split(/\r\n|\r|\n/);
  const out: string[] = [];
  let inList = false;

  const closeList = () => {
    if (inList) {
      out.push("\\end{itemize}");
      inList = false;
    }
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      closeList();
      continue;
    }
    if (line.startsWith("## ")) {
      closeList();
      out.push(`\\subsection*{${escapeLatex(line.slice(3).trim())}}`);
      continue;
    }
    if (line.startsWith("# ")) {
      closeList();
      out.push(`\\section*{${escapeLatex(line.slice(2).trim())}}`);
      continue;
    }
    if (line.startsWith("- ") || line.startsWith("* ")) {
      if (!inList) {
        out.push("\\begin{itemize}");
        inList = true;
      }
      out.push(`  \\item ${escapeLatex(line.slice(2).trim())}`);
      continue;
    }
    closeList();
    out.push(escapeLatex(line) + "\n");
  }
  closeList();
  return out.join("\n");
}

function chartDatasetOf(data: FlowchartData): { columns: string[]; rows: Record<string, unknown>[] } {
  const raw = data as unknown as {
    dataset?: { columns?: string[]; rows?: Record<string, unknown>[] };
  };
  return {
    columns: Array.isArray(raw?.dataset?.columns) ? raw.dataset!.columns! : [],
    rows: Array.isArray(raw?.dataset?.rows) ? raw.dataset!.rows! : [],
  };
}

/** Build a self-contained Word-compatible HTML document (.doc) with figure, alt text, tables, and description. */
export async function buildWordDocumentHtml(args: TurnInArgs): Promise<string> {
  const type = normalizeDiagramType(args.type);
  const title = (args.title ?? "").trim() || "STEM Figure";
  const shortAlt = (args.shortAlt ?? "").trim() || title;
  const summary = (args.summary ?? "").trim();
  const sections: string[] = [];

  if (type === "circuit") {
    const circuit = circuitOf(args.data);
    if (args.imageDataUrl) {
      sections.push(
        `<figure><img src="${escapeHtml(args.imageDataUrl)}" alt="${escapeHtml(shortAlt)}" /><figcaption>${escapeHtml(title)}</figcaption></figure>`
      );
    } else if (circuit?.tactile?.schematic_svg) {
      sections.push(
        `<figure>${sanitizeSvgForAccessibleUse(shortAlt, circuit.tactile.schematic_svg)}<figcaption>${escapeHtml(title)}</figcaption></figure>`
      );
    }
    if (circuit?.logic?.expressions?.length) {
      const exprItems = circuit.logic.expressions
        .map((e) => `<li><code>${escapeHtml(e.name)} = ${escapeHtml(e.text)}</code></li>`)
        .join("\n");
      sections.push(`<h2>Boolean expressions</h2><ul>${exprItems}</ul>`);
    }
    const tt = circuit?.logic?.truth_table;
    if (tt?.columns?.length && tt.rows?.length) {
      sections.push(
        `<h2>${circuit?.logic?.sequential ? "State table" : "Truth table"}</h2>` +
          htmlTable(
            circuit?.logic?.sequential ? "State table" : "Truth table",
            tt.columns,
            tt.rows.map((r) => r.map((v) => String(v)))
          )
      );
    }
  } else if (type === "chart") {
    if (args.imageDataUrl) {
      sections.push(
        `<figure><img src="${escapeHtml(args.imageDataUrl)}" alt="${escapeHtml(shortAlt)}" /><figcaption>${escapeHtml(title)}</figcaption></figure>`
      );
    }
    const { columns, rows } = chartDatasetOf(args.data);
    if (columns.length > 0) {
      sections.push(
        `<h2>Data table</h2>` +
          htmlTable(
            title,
            columns,
            rows.map((r) => columns.map((c) => (r?.[c] === null || r?.[c] === undefined ? "" : String(r[c]))))
          )
      );
    }
  } else if (type === "described") {
    if (args.imageDataUrl) {
      sections.push(
        `<figure><img src="${escapeHtml(args.imageDataUrl)}" alt="${escapeHtml(shortAlt)}" /><figcaption>${escapeHtml(title)}</figcaption></figure>`
      );
    }
  } else {
    // Flowchart & Arboretum data structures
    let visualHtml = "";
    try {
      const visual = await buildDiagramVisualForExport({
        mermaidCode: jsonToMermaid(args.data),
        imageUrl: args.imageDataUrl,
      });
      if (visual.kind === "svg") {
        visualHtml = `<figure>${sanitizeSvgForAccessibleUse(shortAlt, visual.svgMarkup)}<figcaption>${escapeHtml(title)}</figcaption></figure>`;
      } else if (visual.kind === "image") {
        visualHtml = `<figure><img src="${escapeHtml(visual.imageUrl)}" alt="${escapeHtml(shortAlt)}" /><figcaption>${escapeHtml(title)}</figcaption></figure>`;
      }
    } catch {
      if (args.imageDataUrl) {
        visualHtml = `<figure><img src="${escapeHtml(args.imageDataUrl)}" alt="${escapeHtml(shortAlt)}" /><figcaption>${escapeHtml(title)}</figcaption></figure>`;
      }
    }
    if (visualHtml) sections.push(visualHtml);

    const nodes = Array.isArray(args.data?.nodes) ? args.data.nodes : [];
    const edges = Array.isArray(args.data?.edges) ? args.data.edges : [];
    if (nodes.length > 0) {
      const byId = new Map(nodes.map((n) => [n.id, (n.label ?? "").trim() || n.id]));
      sections.push(
        `<h2>Elements</h2>` +
          htmlTable(
            "Figure elements",
            ["ID", "Label", "Shape"],
            nodes.map((n) => [n.id, (n.label ?? "").trim() || n.id, n.shape ?? ""])
          )
      );
      if (edges.length > 0) {
        sections.push(
          `<h2>Connections</h2>` +
            htmlTable(
              "Figure connections",
              ["From", "To", "Label"],
              edges.map((e) => [byId.get(e.source) ?? e.source, byId.get(e.destination) ?? e.destination, e.label ?? ""])
            )
        );
      }
    }
  }

  if (shortAlt) {
    sections.push(`<h2>Short alt text</h2><p>${escapeHtml(shortAlt)}</p>`);
  }
  if (summary) {
    sections.push(`<h2>Long description</h2>${markdownToBasicHtml(summary)}`);
  }
  if (args.notes && args.notes.length > 0) {
    const items = args.notes
      .map((n) => {
        const scope = n.target_label ? `<strong>${escapeHtml(n.target_label)}:</strong> ` : "";
        return `<li>${scope}${escapeHtml(n.body)}</li>`;
      })
      .join("\n");
    sections.push(`<h2>Study notes</h2><ul>${items}</ul>`);
  }

  return `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:w="urn:schemas-microsoft-com:office:word"
      lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: Calibri, Arial, sans-serif; line-height: 1.5; color: #111; }
    h1 { font-size: 18pt; margin-bottom: 8pt; }
    h2 { font-size: 13pt; margin-top: 14pt; margin-bottom: 6pt; }
    table { border-collapse: collapse; width: 100%; margin: 8pt 0; }
    th, td { border: 1px solid #666; padding: 4pt 6pt; text-align: left; }
    th { background: #f0f0f0; }
    img, svg { max-width: 100%; height: auto; }
    figcaption { font-style: italic; color: #444; margin-top: 4pt; }
  </style>
</head>
<body>
  <h1>${escapeHtml(title)}</h1>
  ${sections.join("\n  ")}
</body>
</html>`;
}

/** Build a standalone, LuaLaTeX PDF/UA-2 tagged LaTeX (.tex) document suitable for homework submission. */
export function buildLatexTurnInDocument(args: TurnInArgs): string {
  const type = normalizeDiagramType(args.type);
  const title = (args.title ?? "").trim() || "STEM Figure";
  const shortAlt = (args.shortAlt ?? "").trim();
  const summary = (args.summary ?? "").trim();
  const circuit = type === "circuit" ? circuitOf(args.data) : null;

  const packages = [
    "\\usepackage{booktabs}",
    "\\usepackage{hyperref}",
    ...(circuit ? ["\\usepackage{circuitikz}"] : []),
  ];

  const body: string[] = [
    `\\section*{${escapeLatex(title)}}`,
    ...(shortAlt ? [`\\paragraph{Alt text.} ${escapeLatex(shortAlt)}`] : []),
  ];

  if (circuit) {
    if (circuit.latex?.environment?.trim()) {
      const envWithAlt = injectTikzAlt(circuit.latex.environment.trim(), shortAlt || title);
      body.push(
        `\\begin{figure}[htbp]\n\\centering\n${envWithAlt}\n\\caption{${escapeLatex(title)}}\n\\end{figure}`
      );
    }
    if (circuit.logic?.expressions?.length) {
      const exprs = circuit.logic.expressions
        .map((e) => {
          const rhs = (e.latex || "").replace(/[\r\n\u2028\u2029]/g, " ").trim();
          return `  \\item $${escapeLatex(e.name)} = ${rhs || escapeLatex(e.text)}$`;
        })
        .join("\n");
      body.push(`\\subsection*{Boolean expressions}\n\\begin{itemize}\n${exprs}\n\\end{itemize}`);
    }
    const tt = circuit.logic?.truth_table;
    if (tt?.columns?.length && tt.rows?.length) {
      body.push(
        latexTable(
          circuit.logic?.sequential ? "State table" : "Truth table",
          tt.columns,
          tt.rows.map((r) => r.map((v) => String(v)))
        )
      );
    }
  } else if (type === "chart") {
    const { columns, rows } = chartDatasetOf(args.data);
    if (columns.length > 0) {
      body.push(
        latexTable(
          shortAlt || title,
          columns,
          rows.map((r) => columns.map((c) => (r?.[c] === null || r?.[c] === undefined ? "" : String(r[c]))))
        )
      );
    }
  } else if (type !== "described") {
    const nodes = Array.isArray(args.data?.nodes) ? args.data.nodes : [];
    const edges = Array.isArray(args.data?.edges) ? args.data.edges : [];
    if (nodes.length > 0) {
      const byId = new Map(nodes.map((n) => [n.id, (n.label ?? "").trim() || n.id]));
      body.push(
        latexTable(
          `${title} elements`,
          ["ID", "Label", "Shape"],
          nodes.map((n) => [n.id, (n.label ?? "").trim() || n.id, n.shape ?? ""])
        )
      );
      if (edges.length > 0) {
        body.push(
          latexTable(
            `${title} connections`,
            ["From", "To", "Label"],
            edges.map((e) => [byId.get(e.source) ?? e.source, byId.get(e.destination) ?? e.destination, e.label ?? ""])
          )
        );
      }
    }
  }

  if (summary) {
    body.push(`\\subsection*{Long description}\n${markdownToLatex(summary)}`);
  }

  if (args.notes && args.notes.length > 0) {
    const items = args.notes
      .map((n) => {
        const prefix = n.target_label ? `\\textbf{${escapeLatex(n.target_label)}:} ` : "";
        return `  \\item ${prefix}${escapeLatex(n.body)}`;
      })
      .join("\n");
    body.push(`\\subsection*{Study notes}\n\\begin{itemize}\n${items}\n\\end{itemize}`);
  }

  return `\\DocumentMetadata{
  lang = en,
  tagging = on,
  pdfstandard = ua-2,
}
\\documentclass{article}
${packages.join("\n")}

\\begin{document}

${body.join("\n\n")}

\\end{document}
`;
}

export function turnInFileName(title: string | null | undefined, ext: "doc" | "tex"): string {
  return `${fileNameBase(title)}-turn-in.${ext}`;
}
