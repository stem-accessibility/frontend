import React, { Suspense, useMemo, useState } from "react";
import type { FlowchartData } from "../../types/types";
import { isDataStructure, normalizeDiagramType } from "../../imageTypes/diagramTypes";
import { viewsForType } from "../../imageTypes/views";
import type { ViewId } from "../../imageTypes/views";
import AccessibleTable from "./AccessibleTable";
import NavigableList from "./NavigableList";
import AccessibleMarkdown from "./AccessibleMarkdown";
import Tactile from "./TactileRenderer";
import AltTextView from "./AltTextView";
import BrailleView from "./BrailleView";
import ReadAloudControls from "./ReadAloudControls";
import { TypedNavigable, TypedTable, TypedTactile, tactileViewHasKey } from "../../features/diagrams/views/TypedViews";
import { circuitOf } from "../../features/circuits/circuitData";
import CircuitExplore from "../../features/circuits/views/CircuitExplore";
import CircuitConnections from "../../features/circuits/views/CircuitConnections";
import { CircuitTiming, CircuitTruthTable } from "../../features/circuits/views/CircuitTables";
import CircuitTactile from "../../features/circuits/views/CircuitTactile";
import CircuitLatex, { CircuitPicture } from "../../features/circuits/views/CircuitLatex";
import { buildSourceDownloads } from "../exports/sourceExport";
import { buildLatexTurnInDocument, buildWordDocumentHtml, turnInFileName } from "../exports/turnInExport";
import { downloadTextFile } from "../exports/export-utils";

// A saved chart draws with the chart libraries, so they load only when one is opened.
const ChartRowView = React.lazy(() => import("../../features/charts/ChartRowView"));

type Props = {
  data: FlowchartData;
  /** Saved diagram type (`flowchart_type`); anything unknown is treated as a flowchart. */
  diagramType?: string | null;
  summary: string;
  shortAlt?: string | null;
  title?: string | null;
  imageDataUrl?: string | null;
  /** Editor route, so an empty Alt text view can link back to it. */
  editPath?: string;
  /** Shared page address, written into the braille file. */
  shareUrl?: string | null;
  /** Address to copy from the Share row. When given, the page shows Copy link and Copy alt text. */
  copyLinkUrl?: string | null;
  /** Where the data page is (a link for developers and researchers in the Share row). */
  developersPath?: string | null;
  /** View to start on, e.g. from `?view=` in the URL. Falls back to the type's default. */
  initialView?: string | null;
  onViewChange?: (view: ViewId) => void;
};

/** The "Choose a representation" menu and the chosen view, for any diagram type. */
const RepresentationBrowser: React.FC<Props> = ({
  data,
  diagramType,
  summary,
  shortAlt,
  title,
  imageDataUrl,
  editPath,
  shareUrl,
  copyLinkUrl,
  developersPath,
  initialView,
  onViewChange,
}) => {
  const savedType = normalizeDiagramType(diagramType);
  // A circuit row whose circuit data is missing (it should never be) still shows as a flowchart
  // of its projection rather than failing.
  const circuit = savedType === "circuit" ? circuitOf(data) : null;
  const type = savedType === "circuit" && !circuit ? "flowchart" : savedType;
  // Data structures with short values print them on the tactile graphic in braille; everything
  // else gets the numbered graphic and a key, which the braille file then includes.
  // Charts and described images have no tactile graphic, so they have no key either.
  const wordsOrChart = type === "chart" || type === "described";
  const hasKey = useMemo(() => (wordsOrChart ? false : tactileViewHasKey(type, data)), [type, data, wordsOrChart]);
  const sequential = !!circuit?.logic.sequential;
  const timing = !!circuit?.logic.timing;
  const views = useMemo(
    () => viewsForType(type, !hasKey, { sequential, timing }),
    [type, hasKey, sequential, timing]
  );

  const [picked, setPicked] = useState<ViewId | null>(null);
  const requested = (picked ?? initialView) as ViewId | null;
  const view: ViewId = views.some((v) => v.value === requested)
    ? (requested as ViewId)
    : views[0].value;
  const mainViews = views.filter((v) => !v.print);
  const printViews = views.filter((v) => v.print);
  const viewIsPrint = printViews.some((v) => v.value === view);
  // The print fold is closed unless the page was opened on one of its views (for example ?view=braille).
  const [printOpen, setPrintOpen] = useState(viewIsPrint);
  const choose = (next: ViewId) => {
    setPicked(next);
    onViewChange?.(next);
  };
  // A described image is only words: the alt text, then the long description, with no menu.
  const onlyWords = type === "described";
  const copyAlt = async () => {
    try {
      await navigator.clipboard.writeText((shortAlt ?? "").trim());
      setCopyNote("Copied alt text.");
    } catch {
      setCopyNote("Could not copy. Select the text and copy it.");
    }
  };
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(copyLinkUrl ?? "");
      setCopyNote("Copied link.");
    } catch {
      setCopyNote("Could not copy. Select the link and copy it.");
    }
  };
  const [copyNote, setCopyNote] = useState("");
  const [downloadNote, setDownloadNote] = useState("");
  const sourceDownloads = useMemo(
    () => buildSourceDownloads({ type, data, title, shortAlt, summary }),
    [type, data, title, shortAlt, summary]
  );

  const longDescription = wordsOrChart ? (
    <AccessibleMarkdown content={summary} imageAlt={shortAlt ?? ""} />
  ) : circuit ? (
    // The picture is the one the person uploaded (in the fold below), or else the one we drew of the circuit.
    <>
      {!imageDataUrl && (
        <figure className="circuit-figure">
          <CircuitPicture circuit={circuit} shortAlt={shortAlt} />
        </figure>
      )}
      <AccessibleMarkdown content={summary} imageAlt={shortAlt ?? ""} />
    </>
  ) : (
    <AccessibleMarkdown content={summary} imageAlt={shortAlt ?? ""} flowchartData={data} />
  );

  return (
    <div>
      {onlyWords ? (
        <>
          <ReadAloudControls
            text={[shortAlt, summary].filter((s) => (s ?? "").trim()).join("\n\n")}
            label="description"
          />
          <AltTextView shortAlt={shortAlt} editPath={editPath} />
          <div style={{ marginTop: 24 }}>{longDescription}</div>
        </>
      ) : (
        <>
      <label htmlFor="view-select" style={{ fontWeight: "bold" }}>
        View as:
      </label>
      <select
        id="view-select"
        value={viewIsPrint ? "" : view}
        onChange={(e) => choose(e.target.value as ViewId)}
        style={{ marginTop: 10, padding: 6, display: "block" }}
      >
        {viewIsPrint && (
          <option value="" disabled>
            (a print or braille view)
          </option>
        )}
        {mainViews.map((v) => (
          <option key={v.value} value={v.value}>
            {v.label}
          </option>
        ))}
      </select>

      {printViews.length > 0 && (
        <details
          className="print-options"
          open={printOpen}
          onToggle={(e) => setPrintOpen((e.currentTarget as HTMLDetailsElement).open)}
          style={{ marginTop: 10 }}
        >
          <summary>Print and braille options</summary>
          <ul style={{ listStyle: "none", padding: 0, margin: "8px 0" }}>
            {printViews.map((v) => (
              <li key={v.value} style={{ display: "inline-block", marginRight: 8 }}>
                <button
                  type="button"
                  className="btn btn--outline"
                  aria-pressed={view === v.value}
                  onClick={() => choose(v.value)}
                >
                  {v.label}
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}

      <div style={{ marginTop: 24, textAlign: "left" }}>
        {view === "summary" && (
          <>
            <ReadAloudControls text={summary} label="long description" />
            {longDescription}
          </>
        )}
        {view === "alt" && (
          <>
            <ReadAloudControls text={shortAlt ?? ""} label="alt text" />
            <AltTextView shortAlt={shortAlt} editPath={editPath} />
          </>
        )}
        {type === "chart" ? (
          (view === "table" || view === "visual" || view === "navigable" || view === "sound") && (
            <Suspense fallback={<p role="status">Loading chart…</p>}>
              <ChartRowView data={data} view={view} title={title} />
            </Suspense>
          )
        ) : circuit ? (
          <>
            {view === "navigable" && <CircuitExplore ir={circuit.ir} />}
            {view === "connections" && <CircuitConnections ir={circuit.ir} />}
            {view === "table" && <CircuitTruthTable logic={circuit.logic} />}
            {view === "timing" && <CircuitTiming logic={circuit.logic} />}
            {view === "tactile" && <CircuitTactile circuit={circuit} title={title} shortAlt={shortAlt} />}
            {view === "latex" && <CircuitLatex circuit={circuit} title={title} shortAlt={shortAlt} />}
          </>
        ) : (
          <>
            {view === "table" &&
              (isDataStructure(type) ? (
                <TypedTable type={type} data={data} title={title} />
              ) : (
                <AccessibleTable json={data} />
              ))}
            {view === "navigable" &&
              (isDataStructure(type) ? (
                <TypedNavigable type={type} data={data} title={title} />
              ) : (
                <NavigableList jsonData={data} />
              ))}
            {view === "tactile" &&
              (hasKey ? (
                <Tactile json={data} title={title} />
              ) : (
                <TypedTactile type={type} data={data} title={title} />
              ))}
          </>
        )}
        {view === "braille" && (
          // For a circuit the braille file carries the key of the backend's tactile graphic, which
          // older saves don't have: then the file has no key, and the view doesn't promise one.
          <BrailleView
            data={data}
            title={title}
            shortAlt={shortAlt}
            summary={summary}
            includeKey={circuit ? (circuit.tactile.key ?? []).length > 0 : hasKey}
            shareUrl={shareUrl}
          />
        )}
      </div>
        </>
      )}

      {imageDataUrl && (
        <details className="original-picture" style={{ marginTop: 24 }}>
          <summary>Original image</summary>
          <img
            src={imageDataUrl}
            alt={(shortAlt ?? "").trim() || "The original image"}
            style={{ maxWidth: "100%", height: "auto", marginTop: 8 }}
          />
        </details>
      )}

      <details className="source-downloads" style={{ marginTop: 20 }}>
        <summary>Download editable source &amp; turn-in document</summary>
        <ul style={{ listStyle: "none", padding: 0, margin: "8px 0", display: "flex", flexWrap: "wrap", gap: 8 }}>
          {sourceDownloads.map((opt) => (
            <li key={opt.id}>
              <button
                type="button"
                className="btn btn--outline"
                onClick={() => {
                  downloadTextFile(opt.filename, opt.content, opt.mimeType);
                  setDownloadNote(`Downloaded ${opt.label} (${opt.filename}).`);
                }}
              >
                {opt.label}
              </button>
            </li>
          ))}
          <li>
            <button
              type="button"
              className="btn btn--outline"
              onClick={async () => {
                const html = await buildWordDocumentHtml({
                  type,
                  data,
                  title,
                  shortAlt,
                  summary,
                  imageDataUrl,
                });
                const filename = turnInFileName(title, "doc");
                downloadTextFile(filename, html, "application/msword;charset=utf-8");
                setDownloadNote(`Downloaded Word document (${filename}).`);
              }}
            >
              Word document (.doc)
            </button>
          </li>
          <li>
            <button
              type="button"
              className="btn btn--outline"
              onClick={() => {
                const tex = buildLatexTurnInDocument({
                  type,
                  data,
                  title,
                  shortAlt,
                  summary,
                  imageDataUrl,
                });
                const filename = turnInFileName(title, "tex");
                downloadTextFile(filename, tex, "application/x-tex;charset=utf-8");
                setDownloadNote(`Downloaded LaTeX document (${filename}).`);
              }}
            >
              LaTeX document (.tex)
            </button>
          </li>
        </ul>
        {downloadNote && (
          <p role="status" style={{ margin: "4px 0 0", fontSize: 14 }}>
            {downloadNote}
          </p>
        )}
      </details>

      {copyLinkUrl && (
        <div className="share-row" style={{ marginTop: 24 }}>
          <button type="button" className="btn btn--outline" onClick={copyLink}>
            Copy link
          </button>{" "}
          <button type="button" className="btn btn--outline" onClick={copyAlt} disabled={!(shortAlt ?? "").trim()}>
            Copy alt text
          </button>
          {developersPath && (
            <>
              {" "}
              <a href={developersPath}>Developers</a>
            </>
          )}
          <span role="status" style={{ marginLeft: 8 }}>
            {copyNote}
          </span>
        </div>
      )}
    </div>
  );
};

export default RepresentationBrowser;
