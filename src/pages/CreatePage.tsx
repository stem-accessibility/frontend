import { useEffect, useId, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { DIAGRAM_TYPES, normalizeDiagramType, supportsTextEditing } from "../imageTypes/diagramTypes";
import type { DiagramType } from "../imageTypes/diagramTypes";
import { DEFAULT_SHARING, SHARING_OPTIONS, type Sharing } from "../lib/sharing";
import { logResearchEvent } from "../lib/logResearchEvent";
import { useAuth } from "../auth/AuthProvider";
import { guestFetch } from "../lib/guest";
import { startMarkdown, startVisual } from "../features/create/openEditor";
import GuestImageNotice from "../features/create/GuestImageNotice";
import Papa from "papaparse";
import { datasetFromGrid } from "../features/charts/services/csvParse";
import { CsvUploadPanel } from "../features/charts/components/CsvUploadPanel";
import { SONIFICATION_PRESETS } from "../features/charts/sonification/sonificationPresets";
import type { ParsedDataset, SonificationPresetId } from "../types/types";
import "./styles/CreatePage.css";

/**
 * Create: an empty STEM image, written as text (Markdown editor) or drawn (Visual editor). To make one
 * from a picture or a slide deck, use Upload. A chart opens the chart tool.
 */
export default function CreatePage() {
  const id = useId();
  const navigate = useNavigate();
  // "Edit data" on Visualizations brings the table back here to correct it.
  const handoff = useLocation().state as { dataset?: ParsedDataset; title?: string; preset?: SonificationPresetId } | null;
  const fromCharts = !!handoff?.dataset && Array.isArray(handoff.dataset.rows);
  const { user, isLoading: authLoading } = useAuth();
  // Without an account a few choices lead to the login page; one STEM image is kept in this browser.
  const guest = !authLoading && !user;
  const acct = guest ? " (needs an account)" : "";
  const [guestHasImage, setGuestHasImage] = useState(false);
  useEffect(() => {
    if (!guest) return;
    let cancelled = false;
    guestFetch<unknown | null>("/guest/image")
      .then((img) => !cancelled && setGuestHasImage(!!img))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [guest]);
  const [name, setName] = useState(fromCharts ? handoff?.title ?? "" : "");
  const [type, setType] = useState<DiagramType | "chart">(fromCharts ? "chart" : "flowchart");
  const [sharing, setSharing] = useState<Sharing>(DEFAULT_SHARING);
  const [nameMissing, setNameMissing] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  // A chart starts from data: a CSV file, or an example. Both are shown on the Visualizations page.
  const [dataset, setDataset] = useState<ParsedDataset | null>(fromCharts ? handoff!.dataset! : null);
  const [preset, setPreset] = useState<SonificationPresetId | "">(fromCharts ? handoff?.preset ?? "" : "");
  const [dataMissing, setDataMissing] = useState(false);

  const isChart = type === "chart";
  const hasName = name.trim().length > 0;
  const types = DIAGRAM_TYPES.filter((t) => supportsTextEditing(t.value));

  /** Without a name the editors cannot open; say so, and go to the Name field. */
  function needName(go: () => void) {
    if (guest && sharing !== "link") {
      navigate(`/login?mode=signup&next=${encodeURIComponent("/create")}&reason=visibility`);
      return;
    }
    if (guest && guestHasImage) return;
    if (!hasName) {
      setNameMissing(true);
      nameRef.current?.focus();
      return;
    }
    go();
  }

  function openChart() {
    if (!dataset) {
      setDataMissing(true);
      return;
    }
    logResearchEvent({
      event_type: "Create_Chart",
      editor_mode: "chart",
      success: true,
      event_data: { source_page: "CreatePage", has_name: hasName, from_example: !!preset },
    });
    navigate("/charts", {
      state: { dataset, ...(preset ? { preset } : {}), ...(hasName ? { title: name.trim() } : {}) },
    });
  }

  const typeHint = isChart
    ? "A chart or graph, from a CSV file or an example."
    : DIAGRAM_TYPES.find((t) => t.value === type)?.hint;

  return (
    <div className="create-page">
      <div className="create-shell">
        <h1 className="create-title">Create</h1>
        {guest && guestHasImage && <GuestImageNotice next="/create" />}
        <p className="create-subtitle">
          Start an empty STEM image: choose its type, then write it as text or draw it. To make one from a
          picture or a slide deck, use Upload.
        </p>

        <form className="create-form" onSubmit={(e) => e.preventDefault()} noValidate>
          <div className="create-field">
            <label className="create-label" htmlFor={`${id}-name`}>
              Name
            </label>
            <input
              id={`${id}-name`}
              ref={nameRef}
              className="create-input"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (e.target.value.trim()) setNameMissing(false);
              }}
              autoComplete="off"
              aria-required={!isChart}
              aria-invalid={nameMissing && !hasName ? true : undefined}
              aria-describedby={nameMissing && !hasName ? `${id}-name-error` : undefined}
            />
            {nameMissing && !hasName && (
              <p id={`${id}-name-error`} className="create-error">
                Enter a name. It is how you will find this STEM image again.
              </p>
            )}
          </div>

          <div className="create-field">
            <label className="create-label" htmlFor={`${id}-type`}>
              Image type
            </label>
            <select
              id={`${id}-type`}
              className="create-select"
              value={type}
              onChange={(e) => setType(e.target.value === "chart" ? "chart" : normalizeDiagramType(e.target.value))}
              aria-describedby={`${id}-type-hint`}
            >
              {types.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
              <option value="chart">Chart</option>
            </select>
            <p id={`${id}-type-hint`} className="create-hint">
              {typeHint}
            </p>
          </div>

          {isChart && (
            <>
              {dataset && (
                <div className="create-field">
                  <label className="create-label" htmlFor={`${id}-csv`}>
                    Data (CSV)
                  </label>
                  {/* Keyed by the dataset's name and size so choosing a file or an example replaces the text,
                      while typing here does not reset it. */}
                  <textarea
                    id={`${id}-csv`}
                    key={`${dataset.name ?? ""}-${preset}-${fromCharts}`}
                    className="create-input"
                    rows={8}
                    spellCheck={false}
                    defaultValue={Papa.unparse({ fields: dataset.columns, data: dataset.rows.map((r) => dataset.columns.map((c) => r[c] ?? "")) })}
                    onChange={(e) => {
                      const parsed = Papa.parse<unknown[]>(e.target.value, { header: false, dynamicTyping: true, skipEmptyLines: "greedy" });
                      const next = datasetFromGrid(parsed.data as never, dataset.name ?? undefined).dataset;
                      if (next.rows.length > 0 && next.columns.length > 0) {
                        setDataset(next);
                        setDataMissing(false);
                      }
                    }}
                  />
                </div>
              )}
              <CsvUploadPanel
                onDatasetLoaded={(data) => {
                  setDataset(data);
                  setPreset("");
                  setDataMissing(false);
                }}
              />
              <fieldset className="create-fieldset">
                <legend className="create-label">Or start from an example</legend>
                {(Object.keys(SONIFICATION_PRESETS) as SonificationPresetId[]).map((pid) => (
                  <label key={pid} className="create-radio">
                    <input
                      type="radio"
                      name={`${id}-example`}
                      checked={preset === pid}
                      onChange={() => {
                        setPreset(pid);
                        setDataset(SONIFICATION_PRESETS[pid].exampleDataset);
                        setDataMissing(false);
                      }}
                    />
                    <span className="create-radio__label">{SONIFICATION_PRESETS[pid].label}</span>
                  </label>
                ))}
              </fieldset>
              {dataMissing && (
                <p role="alert" className="create-error">
                  Choose a CSV file or an example first.
                </p>
              )}
            </>
          )}

          {!isChart && (
            <fieldset className="create-fieldset">
              <legend className="create-label">Visibility</legend>
              {SHARING_OPTIONS.map((o) => (
                <label key={o.value} className="create-radio">
                  <input
                    type="radio"
                    name={`${id}-sharing`}
                    value={o.value}
                    checked={sharing === o.value}
                    onChange={() => setSharing(o.value)}
                  />
                  <span className="create-radio__label">
                    {o.label}
                    {o.value !== "link" ? acct : ""}
                  </span>
                  <span className="create-radio__help">{o.help}</span>
                </label>
              ))}
            </fieldset>
          )}

          <div className="create-actions" role="group" aria-label="How to start">
            {isChart ? (
              <button type="button" className="btn" onClick={openChart}>
                Show the chart
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="btn"
                  onClick={() => needName(() => navigate(startMarkdown({ name, type: type as DiagramType, sharing, source: "CreatePage" })))}
                >
                  Markdown editor
                </button>
                <button
                  type="button"
                  className="btn btn--outline"
                  onClick={() => needName(() => navigate(startVisual({ name, type: type as DiagramType, sharing, source: "CreatePage" })))}
                >
                  Visual editor
                </button>
              </>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
