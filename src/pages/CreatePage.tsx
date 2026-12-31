import { useEffect, useId, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { DIAGRAM_TYPES, normalizeDiagramType, supportsTextEditing } from "../imageTypes/diagramTypes";
import type { DiagramType } from "../imageTypes/diagramTypes";
import { DEFAULT_SHARING, SHARING_OPTIONS, type Sharing } from "../lib/sharing";
import { logResearchEvent } from "../lib/logResearchEvent";
import { useAuth } from "../auth/AuthProvider";
import { guestFetch } from "../lib/guest";
import { startMarkdown, startVisual } from "../features/create/openEditor";
import { saveDescribedImage } from "../features/create/readers";
import { writeDescription, writeProblem, type WrittenDescription } from "../features/create/writeDescription";
import { isStopped } from "../features/circuits/circuits";
import { FINDABLE_ACCEPT, finderFileProblem } from "../features/create/classify";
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
  const handoff = useLocation().state as { dataset?: ParsedDataset; title?: string; preset?: SonificationPresetId; chart?: boolean; described?: boolean; file?: unknown; row?: unknown; config?: unknown } | null;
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

  // A plain picture: the person uploads it and writes its alt text and long description. Nothing is read.
  const isDescribed = type === "described";
  const [picture, setPicture] = useState<File | null>(toDescribed && handoff?.file instanceof File ? handoff.file : null);
  const [altText, setAltText] = useState("");
  const [longText, setLongText] = useState("");
  const [showPicture, setShowPicture] = useState(false);
  const [saving, setSaving] = useState(false);
  const [describedError, setDescribedError] = useState<{ field: "picture" | "alt" | "save"; message: string } | null>(null);
  const pictureInput = useRef<HTMLInputElement>(null);
  // "Write it for me": one status line (announced once), a failure alert, and a held answer while the person
  // decides whether it replaces what they already wrote.
  const [writeState, setWriteState] = useState<"idle" | "working" | "done" | "kept">("idle");
  const [writeFailure, setWriteFailure] = useState("");
  const [held, setHeld] = useState<WrittenDescription | null>(null);
  const writeRun = useRef(0);
  const writeAbort = useRef<AbortController | null>(null);
  const replaceRef = useRef<HTMLButtonElement>(null);
  useEffect(() => () => writeAbort.current?.abort(), []);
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
      setDescribedError({ field: "picture", message: "Choose a picture." });
      pictureButton.current?.focus();
      return;
    }
    if (!altText.trim()) {
      setDescribedError({ field: "alt", message: "Write the alt text: a short description of the picture." });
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

  function fillWritten(w: WrittenDescription) {
    setAltText(w.short_alt);
    setLongText(w.summary);
    setHeld(null);
    setWriteState("done");
    if (describedError?.field === "alt") setDescribedError(null);
    setTimeout(() => altRef.current?.focus(), 0);
  }

  async function writeForMe() {
    if (writeState === "working") return;
    if (guest) {
      navigate(`/login?mode=signup&next=${encodeURIComponent("/create")}&reason=describe`);
      return;
    }
    if (!picture) {
      setDescribedError({ field: "picture", message: "Choose a picture first." });
      pictureButton.current?.focus();
      return;
    }
    setDescribedError(null);
    setWriteFailure("");
    setHeld(null);
    setWriteState("working");
    const run = ++writeRun.current;
    const ask = new AbortController();
    writeAbort.current = ask;
    try {
      const written = await writeDescription(picture, { signal: ask.signal });
      if (run !== writeRun.current) return; // another picture or press since: this answer is old
      logResearchEvent({
        event_type: "Write_Description",
        editor_mode: "image",
        success: true,
        event_data: { source_page: "CreatePage", file_type: picture.type },
      });
      if (altText.trim() || longText.trim()) {
        // Never overwrite the person's own words without asking.
        setHeld(written);
        setWriteState("idle");
        setTimeout(() => replaceRef.current?.focus(), 0);
      } else {
        fillWritten(written);
      }
    } catch (e) {
      if (run !== writeRun.current || isStopped(e)) return;
      setWriteState("idle");
      setWriteFailure(writeProblem(e));
    }
  }

  const typeHint = isDescribed
    ? "A picture with alt text and a long description, such as a photograph or an illustration."
    : isChart
    ? "A chart or graph, from a CSV file or an example."
    : DIAGRAM_TYPES.find((t) => t.value === type)?.hint;

  return (
    <div className="create-page">
      <div className={isDescribed ? "create-shell create-shell--wide" : "create-shell"}>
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
              <option value="described">Described image</option>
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
                  Picture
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
                    {picture ? "Choose a different picture" : "Choose a picture"}
                  </button>{" "}
                  <span id={`${id}-picture-name`}>{picture ? picture.name : "No picture chosen."}</span>
                </div>
                <input
                  ref={pictureInput}
                  type="file"
                  hidden
                  aria-label="Picture file"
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
                    // An answer for the old picture is not for this one.
                    writeRun.current += 1;
                    writeAbort.current?.abort();
                    setHeld(null);
                    setWriteFailure("");
                    setWriteState("idle");
                  }}
                />
                {describedError?.field === "picture" && (
                  <p id={`${id}-picture-error`} className="create-error">
                    {describedError.message}
                  </p>
                )}
              </div>

              <div className="create-field">
                <label className="create-label" htmlFor={`${id}-alt`}>
                  Alt text
                </label>
                <textarea
                  id={`${id}-alt`}
                  ref={altRef}
                  className="create-input"
                  rows={3}
                  value={altText}
                  aria-required="true"
                  aria-invalid={describedError?.field === "alt" ? true : undefined}
                  aria-describedby={`${id}-alt-hint${describedError?.field === "alt" ? ` ${id}-alt-error` : ""}`}
                  onChange={(e) => {
                    setAltText(e.target.value);
                    if (describedError?.field === "alt") setDescribedError(null);
                  }}
                />
                <p id={`${id}-alt-hint`} className="create-hint">
                  One or two sentences saying what the picture shows.
                </p>
                {describedError?.field === "alt" && (
                  <p id={`${id}-alt-error`} className="create-error">
                    {describedError.message}
                  </p>
                )}
              </div>

              <div className="create-field">
                <label className="create-label" htmlFor={`${id}-long`}>
                  Long description (optional)
                </label>
                <textarea
                  id={`${id}-long`}
                  className="create-input"
                  rows={8}
                  value={longText}
                  onChange={(e) => setLongText(e.target.value)}
                  aria-describedby={`${id}-long-hint`}
                />
                <p id={`${id}-long-hint`} className="create-hint">
                  The full explanation, in Markdown. Write math between dollar signs, for example $a^2 + b^2 = c^2$.
                </p>
              </div>

              <div className="create-field">
                <p id={`${id}-write-note`} className="create-hint">
                  Write it for me sends your picture to an AI model, through OpenRouter, which is set to use only providers
                  that keep no data (zero data retention). These providers are not FERPA approved. Do not use a picture with
                  personal or confidential information.
                </p>
                <div>
                  <button
                    type="button"
                    className="btn btn--outline"
                    onClick={() => void writeForMe()}
                    aria-disabled={writeState === "working" || undefined}
                    aria-describedby={`${id}-write-note`}
                  >
                    Write it for me
                  </button>
                </div>
                {held && (
                  <div role="group" aria-labelledby={`${id}-replace-q`} className="create-replace">
                    <p id={`${id}-replace-q`}>Replace what you wrote?</p>
                    <button ref={replaceRef} type="button" className="btn" onClick={() => fillWritten(held)}>
                      Replace
                    </button>{" "}
                    <button
                      type="button"
                      className="btn btn--outline"
                      onClick={() => {
                        setHeld(null);
                        setWriteState("kept");
                        setTimeout(() => altRef.current?.focus(), 0);
                      }}
                    >
                      Keep
                    </button>
                  </div>
                )}
                {/* One status line, announced once; a failure is its own alert. */}
                <p role="status" className="create-hint">
                  {writeState === "working"
                    ? "Writing the description. This usually takes a few seconds."
                    : writeState === "done"
                    ? "Written. Check it against your picture, then Save."
                    : writeState === "kept"
                    ? "Kept what you wrote."
                    : ""}
                </p>
                {writeFailure && (
                  <p role="alert" className="create-error">
                    {writeFailure}
                  </p>
                )}
              </div>
              </div>
              {/* The picture stays in view while the alt text is written. */}
              {pictureUrl && (
                <figure className="create-described__picture">
                  <img src={pictureUrl} alt="The picture you chose, for you to describe" />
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
              <span className="create-radio__label">Show the picture on the shared page</span>
              <span id={`${id}-show-why`} className="create-radio__help">
                {sharing === "private"
                  ? "Only available when the STEM image is public or has a link."
                  : "Choose this only if you have the right to share the picture."}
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
        </form>
      </div>
    </div>
  );
}
