import React, { useMemo, useState } from "react";
import type { FlowchartData } from "../../types/types";
import { isDataStructure, normalizeDiagramType } from "../../arboretum/diagramTypes";
import { viewsForType } from "../../arboretum/views";
import type { ViewId } from "../../arboretum/views";
import AccessibleTable from "./AccessibleTable";
import NavigableList from "./NavigableList";
import AccessibleMarkdown from "./AccessibleMarkdown";
import Tactile from "./TactileRenderer";
import AltTextView from "./AltTextView";
import BrailleView from "./BrailleView";
import { TypedNavigable, TypedTable, TypedTactile, tactileViewHasKey } from "./typed/TypedViews";
import { circuitOf } from "../../lib/circuitData";
import CircuitExplore from "./circuit/CircuitExplore";
import CircuitConnections from "./circuit/CircuitConnections";
import { CircuitTiming, CircuitTruthTable } from "./circuit/CircuitTables";
import CircuitTactile from "./circuit/CircuitTactile";
import CircuitLatex, { CircuitPicture } from "./circuit/CircuitLatex";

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
  const hasKey = useMemo(() => tactileViewHasKey(type, data), [type, data]);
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

  return (
    <div>
      <label htmlFor="view-select" style={{ fontWeight: "bold" }}>
        Choose a representation:
      </label>
      <select
        id="view-select"
        value={view}
        onChange={(e) => {
          const next = e.target.value as ViewId;
          setPicked(next);
          onViewChange?.(next);
        }}
        style={{ marginTop: 10, padding: 6, display: "block" }}
      >
        {views.map((v) => (
          <option key={v.value} value={v.value}>
            {v.label}
          </option>
        ))}
      </select>

      <div style={{ marginTop: 24, textAlign: "left" }}>
        {view === "summary" &&
          (circuit ? (
            // The picture is the one the person uploaded, or else the one we drew of the circuit.
            <>
              {!imageDataUrl && (
                <figure className="circuit-figure">
                  <CircuitPicture circuit={circuit} shortAlt={shortAlt} />
                </figure>
              )}
              <AccessibleMarkdown content={summary} imageDataUrl={imageDataUrl} imageAlt={shortAlt ?? ""} />
            </>
          ) : (
            <AccessibleMarkdown
              content={summary}
              imageDataUrl={imageDataUrl}
              imageAlt={shortAlt ?? ""}
              flowchartData={data}
            />
          ))}
        {view === "alt" && <AltTextView shortAlt={shortAlt} title={title} editPath={editPath} />}
        {circuit ? (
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
    </div>
  );
};

export default RepresentationBrowser;
