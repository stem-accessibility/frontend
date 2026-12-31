import { useEffect, useId, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { DIAGRAM_TYPES, normalizeDiagramType, supportsTextEditing } from "../imageTypes/diagramTypes";
import type { DiagramType } from "../imageTypes/diagramTypes";
import { DEFAULT_SHARING, SHARING_OPTIONS, type Sharing } from "../lib/sharing";
import { logResearchEvent } from "../lib/logResearchEvent";
import { useAuth } from "../auth/AuthProvider";
import { guestFetch } from "../lib/guest";
import { startMarkdown, startVisual } from "../features/create/openEditor";
import { parseImportedSource } from "../features/create/importSource";
import { parseMermaidText } from "../features/diagrams/mermaidText";
import { apiFetch, publicFetch } from "../lib/api";
import RepresentationBrowser from "../components/access-reps/RepresentationBrowser";
import type { FlowchartData } from "../types/types";
import { saveDescribedImage } from "../features/create/readers";
import DescribedFields from "../components/editor/DescribedFields";
import { FINDABLE_ACCEPT, finderFileProblem } from "../features/create/classify";
import GuestImageNotice from "../features/create/GuestImageNotice";
import Papa from "papaparse";
import { datasetFromGrid } from "../features/charts/services/csvParse";
import { CsvUploadPanel } from "../features/charts/components/CsvUploadPanel";
import { SONIFICATION_PRESETS } from "../features/charts/sonification/sonificationPresets";
import type { ParsedDataset, SonificationPresetId } from "../types/types";
import "./styles/CreatePage.css";

/**
 * Create: an empty figure, written as text (Markdown editor) or drawn (Visual editor). To make one
 * from a picture or a slide deck, use Upload. A chart opens the chart tool.
 */
export default function CreatePage() {
  const id = useId();
  const navigate = useNavigate();
  // "Edit data" on Visualizations brings the table back here to correct it.
  const handoff = useLocation().state as { dataset?: ParsedDataset; title?: string; preset?: SonificationPresetId; chart?: boolean; described?: boolean; file?: unknown; row?: unknown; config?: unknown } | null;
  const fromCharts = !!handoff?.dataset && Array.isArray(handoff.dataset.rows);
  const { user, isLoading: authLoading } = useAuth();
  // Without an account a few choices lead to the login page; one figure is kept in this browser.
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
  const toChart = fromCharts || !!handoff?.chart;
  // Upload hands over a picture it could not read, to be described by the person.
  const toDescribed = !!handoff?.described;
  const [name, setName] = useState(toChart || toDescribed ? handoff?.title ?? "" : "");
  const [type, setType] = useState<DiagramType | "chart" | "described">(toChart ? "chart" : toDescribed ? "described" : "flowchart");
  const [sharing, setSharing] = useState<Sharing>(DEFAULT_SHARING);
  const [nameMissing, setNameMissing] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  // A chart starts from data: a CSV file, or an example. Both are shown on the Visualizations page.
  const [dataset, setDataset] = useState<ParsedDataset | null>(fromCharts ? handoff!.dataset! : null);
  const [preset, setPreset] = useState<SonificationPresetId | "">(fromCharts ? handoff?.preset ?? "" : "");
  const [dataMissing, setDataMissing] = useState(false);
  const [importError, setImportError] = useState("");
  const [importing, setImporting] = useState(false);
  const [testPreview, setTestPreview] = useState<{
    title: string;
    type: DiagramType;
    data: FlowchartData;
  } | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);

  // A plain picture: the person uploads it and writes its alt text and long description. Nothing is read.
  const isDescribed = type === "described";
  const [picture, setPicture] = useState<File | null>(toDescribed && handoff?.file instanceof File ? handoff.file : null);
  const [altText, setAltText] = useState("");
  const [longText, setLongText] = useState("");
  const [showPicture, setShowPicture] = useState(false);
  const [saving, setSaving] = useState(false);
  const [describedError, setDescribedError] = useState<{ field: "picture" | "alt" | "save"; message: string } | null>(null);
  const pictureInput = useRef<HTMLInputElement>(null);
  const [pictureUrl, setPictureUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!picture || typeof URL.createObjectURL !== "function") {
      setPictureUrl(null);
      return;
    }
    const url = URL.createObjectURL(picture);
    setPictureUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [picture]);
  const pictureButton = useRef<HTMLButtonElement>(null);
  const altRef = useRef<HTMLTextAreaElement>(null);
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
      state: {
        dataset,
        sharing,
        ...(preset ? { preset } : {}),
        ...(hasName ? { title: name.trim() } : {}),
        // Correcting a saved chart's data: carry which one it is, so it is updated rather than copied.
        ...(fromCharts && handoff?.row ? { row: handoff.row, config: handoff.config } : {}),
      },
    });
  }

  async function handleImportSourceFile(file: File | null) {
    if (!file || importing) return;
    setImportError("");
    setImporting(true);
    try {
      const text = await file.text();
      const parsed = parseImportedSource(file.name, text);
      if (!parsed.ok) {
        setImportError(parsed.error);
        return;
      }
      const chosenTitle = name.trim() || parsed.value.suggestedTitle;

      if (parsed.value.kind === "diagram_json") {
        const chosenType = parsed.value.suggestedType ?? (isChart || isDescribed ? "flowchart" : (type as DiagramType));
        if (guest) {
          setTestPreview({ title: chosenTitle, type: chosenType, data: parsed.value.data });
          return;
        }
        const path = startVisual({ name: chosenTitle, type: chosenType, sharing, source: "CreatePageImport" });
        try {
          localStorage.setItem("latestFlowchartJson", JSON.stringify(parsed.value.data));
        } catch {
          /* ignore storage failures */
        }
        navigate(path);
        return;
      }

      if (parsed.value.kind === "mermaid") {
        const chosenType = parsed.value.suggestedType ?? (isChart || isDescribed ? "flowchart" : (type as DiagramType));
        if (guest) {
          const rendered = parseMermaidText(parsed.value.mermaidText);
          if (rendered.error) {
            setImportError(rendered.error);
            return;
          }
          setTestPreview({ title: chosenTitle, type: chosenType, data: rendered.data });
          return;
        }
        const path = startMarkdown({ name: chosenTitle, type: chosenType, sharing, source: "CreatePageImport" });
        try {
          localStorage.setItem("pendingMarkdown", parsed.value.mermaidText);
        } catch {
          /* ignore storage failures */
        }
        navigate(path);
        return;
      }

      if (parsed.value.kind === "chart") {
        if (guest) {
          setTestPreview({
            title: chosenTitle,
            type: "chart",
            data: {
              nodes: [],
              edges: [],
              dataset: parsed.value.dataset,
              config: parsed.value.config ?? {},
            } as unknown as FlowchartData,
          });
          return;
        }
        navigate("/charts", {
          state: {
            dataset: parsed.value.dataset,
            sharing,
            title: chosenTitle,
            ...(parsed.value.config ? { config: parsed.value.config } : {}),
          },
        });
        return;
      }

      if (parsed.value.kind === "circuit_netlist") {
        if (guest) {
          const previewed = await publicFetch<{ json_data: FlowchartData }>("/circuits/preview-public", {
            method: "POST",
            body: JSON.stringify({ json_data: { circuit: { netlist: parsed.value.netlist } } }),
          });
          setTestPreview({ title: chosenTitle, type: "circuit", data: previewed.json_data });
          return;
        }
        const created = await apiFetch<{ flowchart_id: string }>("/flowcharts", {
          method: "POST",
          body: JSON.stringify({
            flowchart_type: "circuit",
            title: chosenTitle,
            sharing,
            json_data: { circuit: { netlist: parsed.value.netlist } },
          }),
        });
        navigate(`/editor/${encodeURIComponent(created.flowchart_id)}`);
      }
    } catch (err: any) {
      setImportError(err?.message || "Could not import this source file.");
    } finally {
      setImporting(false);
      if (importInputRef.current) importInputRef.current.value = "";
    }
  }

  async function saveDescribed() {
    if (saving) return;
    if (guest) {
      navigate(`/login?mode=signup&next=${encodeURIComponent("/create")}&reason=described`);
      return;
    }
    if (!hasName) {
      setNameMissing(true);
      nameRef.current?.focus();
      return;
    }
    if (!picture) {
      setDescribedError({ field: "picture", message: "Choose an image." });
      pictureButton.current?.focus();
      return;
    }
    if (!altText.trim()) {
      setDescribedError({ field: "alt", message: "Write the alt text: a short description of the image." });
      altRef.current?.focus();
      return;
    }
    setDescribedError(null);
    setSaving(true);
    try {
      const done = await saveDescribedImage({
        file: picture,
        name,
        altText,
        longDescription: longText,
        sharing,
        imagePublic: showPicture && sharing !== "private",
      });
      navigate(`/flowchart/${encodeURIComponent(done.id)}`);
    } catch (e) {
      setDescribedError({
        field: "save",
        message: `We couldn’t save it: ${e instanceof Error && e.message ? e.message.replace(/^\d{3}[^:]*:\s*/, "") : "try again"}`,
      });
      setSaving(false);
    }
  }

  const typeHint = isDescribed
    ? "An image with alt text and a long description, such as a photograph or an illustration."
    : isChart
    ? "A chart or graph, from a CSV file or an example."
    : DIAGRAM_TYPES.find((t) => t.value === type)?.hint;

  return (
    <div className="create-page">
      <div className={isDescribed ? "create-shell create-shell--wide" : "create-shell"}>
        <h1 className="create-title">Create</h1>
        {guest && guestHasImage && <GuestImageNotice next="/create" />}
        <p className="create-subtitle">
          Start an empty figure: choose its type, then write it as text or draw it. To make one from a
          image or a slide deck, use Upload.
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
                Enter a name. It is how you will find this figure again.
              </p>
            )}
          </div>

          <div className="create-field">
            <label className="create-label" htmlFor={`${id}-type`}>
              Figure type
            </label>
            <select
              id={`${id}-type`}
              className="create-select"
              value={type}
              onChange={(e) =>
                setType(
                  e.target.value === "chart" ? "chart" : e.target.value === "described" ? "described" : normalizeDiagramType(e.target.value)
                )
              }
              aria-describedby={`${id}-type-hint`}
            >
              {types.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
              <option value="chart">Chart</option>
              <option value="described">Described figure</option>
            </select>
            <p id={`${id}-type-hint`} className="create-hint">
              {typeHint}
            </p>
          </div>

          {isDescribed && (
            <div className="create-described">
              <div className="create-described__fields">
              <div className="create-field">
                <span className="create-label" id={`${id}-picture-label`}>
                  Image
                </span>
                <div>
                  <button
                    ref={pictureButton}
                    type="button"
                    className="btn btn--outline"
                    aria-describedby={`${id}-picture-name${describedError?.field === "picture" ? ` ${id}-picture-error` : ""}`}
                    aria-invalid={describedError?.field === "picture" ? true : undefined}
                    onClick={() => pictureInput.current?.click()}
                  >
                    {picture ? "Choose a different image" : "Choose an image"}
                  </button>{" "}
                  <span id={`${id}-picture-name`}>{picture ? picture.name : "No image chosen."}</span>
                </div>
                <input
                  ref={pictureInput}
                  type="file"
                  hidden
                  aria-label="Image file"
                  accept={FINDABLE_ACCEPT}
                  onChange={(e) => {
                    const picked = e.target.files?.[0] ?? null;
                    e.target.value = "";
                    if (!picked) return;
                    const problem = finderFileProblem(picked);
                    if (problem) {
                      setDescribedError({ field: "picture", message: problem });
                      return;
                    }
                    setPicture(picked);
                    setDescribedError(null);
                  }}
                />
                {describedError?.field === "picture" && (
                  <p id={`${id}-picture-error`} className="create-error">
                    {describedError.message}
                  </p>
                )}
              </div>

              <DescribedFields
                id={id}
                altText={altText}
                onAltText={setAltText}
                longText={longText}
                onLongText={setLongText}
                altRef={altRef}
                altError={describedError?.field === "alt" ? describedError.message : null}
                onAltTyped={() => describedError?.field === "alt" && setDescribedError(null)}
                picture={picture}
                signedIn={!guest}
                onNeedAccount={() => navigate(`/login?mode=signup&next=${encodeURIComponent("/create")}&reason=describe`)}
                onNeedPicture={() => {
                  setDescribedError({ field: "picture", message: "Choose an image first." });
                  pictureButton.current?.focus();
                }}
                nextStep="Save"
                sourcePage="CreatePage"
              />
              </div>
              {/* The picture stays in view while the alt text is written. */}
              {pictureUrl && (
                <figure className="create-described__picture">
                  <img src={pictureUrl} alt="The image you chose, for you to describe" />
                  <figcaption>{picture?.name}</figcaption>
                </figure>
              )}
            </div>
          )}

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

          {isDescribed && (
            <label className="create-radio">
              <input
                type="checkbox"
                checked={showPicture && sharing !== "private"}
                aria-disabled={sharing === "private" ? "true" : undefined}
                aria-describedby={`${id}-show-why`}
                onChange={(e) => sharing !== "private" && setShowPicture(e.target.checked)}
              />
              <span className="create-radio__label">Show the image on the shared page</span>
              <span id={`${id}-show-why`} className="create-radio__help">
                {sharing === "private"
                  ? "Only available when the figure is public or has a link."
                  : "Choose this only if you have the right to share the image."}
              </span>
            </label>
          )}

          {describedError?.field === "save" && (
            <p role="alert" className="create-error">
              {describedError.message}
            </p>
          )}

          <div className="create-actions" role="group" aria-label="How to start">
            {isDescribed ? (
              <button type="button" className="btn" onClick={() => void saveDescribed()} aria-disabled={saving || undefined}>
                {saving ? "Saving…" : "Save"}
              </button>
            ) : isChart ? (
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

          <details style={{ marginTop: 20 }}>
            <summary>Or import an edited source file (.mmd, .json, .csv)</summary>
            <p className="create-help" style={{ marginTop: 8 }}>
              {guest
                ? "Upload a Mermaid diagram (.mmd), figure or chart JSON (.json), circuit netlist (.json), or CSV table (.csv) to test and download accessible versions here without signing in. Nothing is saved and no shareable link is created."
                : "Upload a Mermaid diagram (.mmd), figure or chart JSON (.json), circuit netlist (.json), or CSV table (.csv) to open and edit it here."}
            </p>
            <input
              ref={importInputRef}
              id={`${id}-import-source`}
              type="file"
              accept=".mmd,.json,.csv,.txt"
              style={{ marginTop: 8 }}
              aria-label="Choose a source file to import"
              disabled={importing}
              onChange={(e) => void handleImportSourceFile(e.target.files?.[0] ?? null)}
            />
            {importing && (
              <p role="status" className="create-help">
                Importing source file…
              </p>
            )}
            {importError && (
              <p role="alert" className="create-error">
                {importError}
              </p>
            )}
          </details>
        </form>

        {testPreview && (
          <section
            aria-labelledby={`${id}-test-preview-heading`}
            style={{ marginTop: 24, paddingTop: 20, borderTop: "1px solid #d4d4d8" }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12, flexWrap: "wrap" }}>
              <h2 id={`${id}-test-preview-heading`} style={{ margin: 0 }}>
                Test preview: {testPreview.title}
              </h2>
              <button type="button" className="btn btn--outline" onClick={() => setTestPreview(null)}>
                Clear test preview
              </button>
            </div>
            <p role="status" className="create-help" style={{ marginTop: 6 }}>
              Test preview only — not saved and no shareable link was created. Sign in to save or publish.
            </p>
            <RepresentationBrowser
              data={testPreview.data}
              diagramType={testPreview.type}
              summary=""
              shortAlt={testPreview.title}
              title={testPreview.title}
            />
          </section>
        )}
      </div>
    </div>
  );
}
