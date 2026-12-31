import { useEffect, useId, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { logResearchEvent } from "../lib/logResearchEvent";
import { guestFetch } from "../lib/guest";
import { DIAGRAM_TYPES, supportsImageUpload } from "../imageTypes/diagramTypes";
import type { DiagramType } from "../imageTypes/diagramTypes";
import { SHARING_OPTIONS, type Sharing, DEFAULT_SHARING } from "../lib/sharing";
import { getCircuitOptions } from "../features/circuits/circuits";
import type { CircuitOptions } from "../features/circuits/circuit";
import ReadingView from "../features/create/ReadingView";
import GuestImageNotice from "../features/create/GuestImageNotice";
import { MAKES } from "../features/create/makes";
import {
  classifyImage,
  FINDABLE_ACCEPT,
  finderFileProblem,
  foundTypeOf,
  type FoundType,
} from "../features/create/classify";
import { isStopped, readCircuitPicture, readFailure, readFlowchartPicture } from "../features/create/readers";
import { startVisual } from "../features/create/openEditor";
import { normalizeDiagramType } from "../imageTypes/diagramTypes";
import "./styles/CreatePage.css";

type Ai = "" | "ok" | "local";
type Original = "keep" | "discard" | "show";
type Problem = { field: string; message: string };

const DECK_ACCEPT = ".pdf,application/pdf";
const TYPE_LABEL: Record<FoundType, string> = {
  flowchart: "Flowchart",
  tree: "Tree",
  bt: "Binary tree",
  ll: "Linked list",
  circuit: "Logic circuit",
  chart: "Chart",
  described: "Described image",
};
const megabytes = (bytes: number) => `${Math.round((bytes / (1024 * 1024)) * 10) / 10} MB`;

/**
 * Upload: a single picture, or a whole slide deck. For a picture, the person says its name, type (or
 * "Automatic"), who can see it, whether AI may be used and what happens to the original, then presses
 * one button. Nothing is sent before that. With AI allowed and "Automatic", the type is found first;
 * then the picture is read and saved, and the editor opens. No second press.
 */
export default function UploadPage() {
  const id = useId();
  const navigate = useNavigate();
  const { user, isLoading: authLoading } = useAuth();
  // Without an account the page is the same, but a few choices need one: they lead to the login page.
  const guest = !authLoading && !user;
  const needsAccount = (reason: string) => navigate(`/login?mode=signup&next=${encodeURIComponent("/upload")}&reason=${reason}`);
  const acct = guest ? " (needs an account)" : "";

  const [file, setFile] = useState<File | null>(null);
  const [fileProblem, setFileProblem] = useState("");
  const [name, setName] = useState("");
  const [type, setType] = useState<"auto" | DiagramType>("auto");
  const [sharing, setSharing] = useState<Sharing>(DEFAULT_SHARING);
  const [ai, setAi] = useState<Ai>("");
  const [original, setOriginal] = useState<Original>("keep");
  const [problems, setProblems] = useState<Problem[]>([]);
  const [attempt, setAttempt] = useState(0);

  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [statusIsError, setStatusIsError] = useState(false);
  const [findError, setFindError] = useState("");
  const [described, setDescribed] = useState<{ what: string; chosen: boolean } | null>(null);
  // Whether this browser already has its one guest STEM image.
  const [guestHasImage, setGuestHasImage] = useState(false);
  const [readingType, setReadingType] = useState<FoundType | null>(null);

  const singleButton = useRef<HTMLButtonElement>(null);
  const singleInput = useRef<HTMLInputElement>(null);
  const deckInput = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const typeRef = useRef<HTMLSelectElement>(null);
  const summaryRef = useRef<HTMLDivElement>(null);

  // Leaving the page stops anything in flight; an answer that arrives later is dropped.
  const leftRef = useRef<AbortController | null>(null);
  useEffect(() => {
    const left = new AbortController();
    leftRef.current = left;
    return () => left.abort();
  }, []);

  // Arriving here from "Upload" in the header: the page has changed but focus would stay behind in the
  // header, so it goes to the first thing to do.
  useEffect(() => {
    singleButton.current?.focus();
  }, []);

  // A person without an account may keep one STEM image in this browser. Original pictures are not kept.
  const signedIn = !!user;
  const originalDefaulted = useRef(false);
  useEffect(() => {
    if (authLoading) return;
    if (!originalDefaulted.current) {
      originalDefaulted.current = true;
      setOriginal(signedIn ? "keep" : "discard");
    }
    if (signedIn) return;
    let cancelled = false;
    guestFetch<unknown | null>("/guest/image")
      .then((img) => !cancelled && setGuestHasImage(!!img))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [authLoading, signedIn]);

  // Circuits are read by an AI model, and only when this server can: ask once.
  const [circuitOptions, setCircuitOptions] = useState<CircuitOptions | null>(null);
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    getCircuitOptions()
      .then((o) => !cancelled && setCircuitOptions(o.available ? o : null))
      .catch(() => !cancelled && setCircuitOptions(null));
    return () => {
      cancelled = true;
    };
  }, [user]);

  // The form has just appeared: the first thing to do is the name.
  const formShown = !!file;
  useEffect(() => {
    if (!formShown) return;
    // After the file chooser closes the browser puts focus back where it likes, so move it a moment later.
    const t = window.setTimeout(() => nameRef.current?.focus(), 0);
    return () => window.clearTimeout(t);
  }, [formShown]);

  // Failed Upload: focus goes to the list of what needs attention.
  useEffect(() => {
    if (attempt > 0 && problems.length > 0) summaryRef.current?.focus();
  }, [attempt, problems.length]);

  const showAllowed = sharing !== "private";
  const keepImage = original !== "discard";
  const imagePublic = original === "show" && showAllowed;

  function chooseSingle(picked: File | null) {
    if (!picked) return;
    const problem = finderFileProblem(picked);
    setFileProblem(problem);
    setFindError("");
    setDescribed(null);
    setStatus("");
    setProblems([]);
    setFile(problem ? null : picked);
  }

  function chooseDeck(picked: File | null) {
    if (!picked) return;
    navigate("/lecture-decks", { state: { file: picked } });
  }

  function validate(): Problem[] {
    const out: Problem[] = [];
    if (!name.trim()) out.push({ field: "name", message: "Enter a name. It is how you will find this STEM image again." });
    if (!ai) out.push({ field: "ai", message: "Choose how AI may be used." });
    if (ai === "local" && type === "auto")
      out.push({ field: "type", message: "Finding the type needs an AI model, so choose the type yourself." });
    if (ai === "local" && type === "circuit")
      out.push({ field: "ai", message: "A circuit can only be read with an AI model. Choose “OK to use AI models”, or choose another type." });
    if (ai === "ok" && type === "circuit" && !circuitOptions)
      out.push({ field: "type", message: "Reading circuits is not available here, so choose another type." });
    if (type === "circuit" && circuitOptions?.max_image_bytes && file && file.size > circuitOptions.max_image_bytes)
      out.push({
        field: "file",
        message: `${file.name} is ${megabytes(file.size)}. Pictures of circuits can be up to ${megabytes(circuitOptions.max_image_bytes)}; choose a smaller one or crop it.`,
      });
    if (guest && guestHasImage && type !== "chart")
      out.push({ field: "type", message: "You already have a STEM image in this browser. Create an account to keep it and make more." });
    return out;
  }

  /** The first choice that needs an account, if this person has none. */
  function firstAccountReason(): string | null {
    if (!guest) return null;
    if (sharing !== "link") return "visibility";
    if (original !== "discard") return "original";
    if (ai === "ok") return "ai";
    if (type === "circuit") return "circuit";
    return null;
  }

  async function upload() {
    if (!file || busy) return;
    const found = validate();
    setProblems(found);
    setAttempt((n) => n + 1);
    if (found.length > 0) return;
    const reason = firstAccountReason();
    if (reason) {
      needsAccount(reason);
      return;
    }

    const signal = leftRef.current?.signal;
    setBusy(true);
    setStatusIsError(false);
    setFindError("");
    setDescribed(null);
    setStatus("");
    const options = { file, name, sharing, keepImage, imagePublic, signal, onStatus: setStatus };
    try {
      let kind: FoundType;
      if (type === "auto") {
        setStatus(`Looking at ${file.name}…`);
        let result;
        try {
          result = await classifyImage(file, { signal });
        } catch (e) {
          if (isStopped(e) || signal?.aborted) return;
          // The finder failed: the reason belongs to the type menu, and the person chooses a type.
          setStatus("");
          setFindError(readFailure(e, "We couldn't look at that picture.") + " Select an image type.");
          typeRef.current?.focus();
          logResearchEvent({
            event_type: "Find_Type",
            editor_mode: "image",
            success: false,
            event_data: { source_page: "UploadPage" },
          });
          return;
        }
        if (signal?.aborted) return;
        kind = foundTypeOf(result.kind);
        logResearchEvent({
          event_type: "Find_Type",
          editor_mode: "image",
          success: true,
          event_data: { source_page: "UploadPage", kind: result.kind, found_type: kind },
        });
        setStatus(`Found: ${TYPE_LABEL[kind]}. ${result.what ? result.what + ". " : ""}Reading it…`);
        if (kind === "described") {
          setStatus("");
          setDescribed({ what: result.what, chosen: false });
          return;
        }
        if (kind === "circuit" && !circuitOptions) {
          setStatus("");
          setFindError("Reading circuits is not available here. Select another image type.");
          typeRef.current?.focus();
          return;
        }
      } else if (type === "described") {
        setDescribed({ what: "", chosen: true });
        return;
      } else {
        kind = type === "chart" ? "chart" : (normalizeDiagramType(type) as FoundType);
      }
      setReadingType(kind);

      if (kind === "chart") {
        logResearchEvent({
          event_type: "Create_Chart",
          editor_mode: "chart",
          success: true,
          event_data: { source_page: "UploadPage", choice: ai },
        });
        navigate("/charts", {
          state: { title: name.trim(), file, choice: ai === "ok" ? "ai" : "local", sharing, keepImage, imagePublic },
        });
        return;
      }
      if (ai === "local") {
        // No local reader for this kind of picture: the editor opens empty, to be filled in by hand.
        navigate(startVisual({ name, type: kind as DiagramType, sharing, source: "UploadPage" }));
        return;
      }
      const done =
        kind === "circuit"
          ? await readCircuitPicture(options)
          : await readFlowchartPicture({ ...options, type: kind as DiagramType });
      if (signal?.aborted) return;
      // justRead: the editor then says what was read from the picture.
      navigate(`/editor/${encodeURIComponent(done.id)}`, {
        state: { justRead: true, ...((done.state as object | undefined) ?? {}) },
      });
    } catch (e) {
      if (isStopped(e) || signal?.aborted) return;
      logResearchEvent({
        event_type: "Image_Processing_Failed",
        editor_mode: "image",
        success: false,
        event_data: { source_page: "UploadPage", error_message: e instanceof Error ? e.message : String(e) },
      });
      setStatus(readFailure(e, "We couldn’t read that picture. Please try again."));
      setStatusIsError(true);
    } finally {
      setBusy(false);
    }
  }

  const errorFor = (field: string) => problems.find((p) => p.field === field)?.message;
  const imageTypes = DIAGRAM_TYPES.filter((t) => supportsImageUpload(t.value));
  const hintFor = type === "auto" ? "" : type === "chart" ? "A chart or graph." : type === "described" ? "A picture with alt text and a long description, such as a photograph or an illustration." : DIAGRAM_TYPES.find((t) => t.value === type)?.hint ?? "";
  const makes = readingType === "circuit" ? MAKES.circuit : readingType && readingType !== "chart" ? MAKES.diagram : [];

  return (
    <div className="create-page">
      <div className="create-shell">
        <h1 className="create-title">Upload a STEM image or slide deck</h1>
        {guest && guestHasImage && <GuestImageNotice next="/upload" />}

        <div className="create-actions" role="group" aria-label="What to upload">
          <button
            ref={singleButton}
            type="button"
            className="btn"
            aria-describedby={`${id}-single-help`}
            onClick={() => singleInput.current?.click()}
          >
            Upload a single image
          </button>
          <button
            type="button"
            className="btn btn--outline"
            aria-describedby={`${id}-deck-help`}
            onClick={() => (guest ? needsAccount("decks") : deckInput.current?.click())}
          >
            Upload a whole slide deck
          </button>
        </div>
        <p className="create-hint">
          <span id={`${id}-single-help`}>A single image: a PNG, JPEG or WebP picture.</span>{" "}
          <span id={`${id}-deck-help`}>A slide deck: a PDF.</span> Slides are online?{" "}
          <Link to="/lecture-decks">Add them from a link</Link>.
        </p>
        <input
          ref={singleInput}
          type="file"
          hidden
          aria-label="Picture"
          accept={FINDABLE_ACCEPT}
          onChange={(e) => {
            const picked = e.target.files?.[0] ?? null;
            e.target.value = ""; // choosing the same file again must still fire
            chooseSingle(picked);
          }}
        />
        <input
          ref={deckInput}
          type="file"
          hidden
          aria-label="Slide deck"
          accept={DECK_ACCEPT}
          onChange={(e) => {
            const picked = e.target.files?.[0] ?? null;
            e.target.value = "";
            chooseDeck(picked);
          }}
        />
        {fileProblem && (
          <p role="alert" className="create-error">
            {fileProblem}
          </p>
        )}

        {file && (
          <form className="create-form" onSubmit={(e) => e.preventDefault()} aria-busy={busy} noValidate>
            <h2>Required information to complete upload</h2>
            <p className="create-hint">
              Picture: <strong>{file.name}</strong>{" "}
              <button type="button" className="action action--ghost" onClick={() => singleInput.current?.click()}>
                Choose a different picture
              </button>
            </p>

            {problems.length > 0 && (
              <div ref={summaryRef} tabIndex={-1} className="create-summary">
                <h3>{problems.length === 1 ? "1 thing needs your attention:" : `${problems.length} things need your attention:`}</h3>
                <ul>
                  {problems.map((p) => (
                    <li key={p.field + p.message}>
                      {p.field === "file" ? (
                        p.message
                      ) : (
                        <a
                          href={`#${id}-${p.field}`}
                          onClick={(e) => {
                            e.preventDefault();
                            document.getElementById(`${id}-${p.field}`)?.focus();
                          }}
                        >
                          {p.message}
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}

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
                onChange={(e) => setName(e.target.value)}
                autoComplete="off"
                aria-required="true"
                aria-invalid={errorFor("name") ? true : undefined}
                aria-describedby={errorFor("name") ? `${id}-name-error` : undefined}
              />
              {errorFor("name") && (
                <p id={`${id}-name-error`} className="create-error">
                  {errorFor("name")}
                </p>
              )}
            </div>

            <div className="create-field">
              <label className="create-label" htmlFor={`${id}-type`}>
                Image type
              </label>
              <select
                id={`${id}-type`}
                ref={typeRef}
                className="create-select"
                value={type}
                onChange={(e) => {
                  setType(e.target.value as "auto" | DiagramType);
                  setFindError("");
                }}
                aria-invalid={findError || errorFor("type") ? true : undefined}
                aria-describedby={
                  [findError ? `${id}-type-find` : "", errorFor("type") ? `${id}-type-error` : "", `${id}-type-hint`]
                    .filter(Boolean)
                    .join(" ")
                }
              >
                <option value="auto">Automatic</option>
                {imageTypes.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                    {t.value === "circuit" ? acct : ""}
                  </option>
                ))}
                <option value="chart">Chart</option>
                <option value="described">Described image</option>
              </select>
              {findError && (
                <p id={`${id}-type-find`} className="create-error">
                  {findError}
                </p>
              )}
              {errorFor("type") && (
                <p id={`${id}-type-error`} className="create-error">
                  {errorFor("type")}
                </p>
              )}
              <p id={`${id}-type-hint`} className="create-hint">
                {type === "auto"
                  ? ai === "local"
                    ? "Finding the type needs an AI model, so with local models only, choose the type yourself."
                    : "We will look at the picture and find its type."
                  : hintFor}
              </p>
            </div>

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

            <fieldset
              className="create-fieldset"
              role="radiogroup"
              aria-required="true"
              aria-invalid={errorFor("ai") ? true : undefined}
              aria-describedby={errorFor("ai") ? `${id}-ai-error` : undefined}
            >
              <legend className="create-label">AI use</legend>
              {errorFor("ai") && (
                <p id={`${id}-ai-error`} className="create-error">
                  {errorFor("ai")}
                </p>
              )}
              <label className="create-radio">
                <input
                  id={`${id}-ai`}
                  type="radio"
                  name={`${id}-ai`}
                  value="ok"
                  checked={ai === "ok"}
                  onChange={() => setAi("ok")}
                  aria-describedby={`${id}-ai-ok-help`}
                />
                <span className="create-radio__label">OK to use AI models{acct}</span>
                <span id={`${id}-ai-ok-help`} className="create-radio__help">
                  The picture is sent to an AI model, through OpenRouter, and flowchart pictures are also sent to Google
                  Cloud Vision to read their text. OpenRouter is set to use only providers that keep no data (zero data
                  retention); Google Cloud Vision is separate and is not covered by that setting. These providers are not
                  FERPA approved. Do not use a picture with personal or confidential information. This is asked again for
                  every image.
                </span>
              </label>
              <label className="create-radio">
                <input
                  type="radio"
                  name={`${id}-ai`}
                  value="local"
                  checked={ai === "local"}
                  onChange={() => setAi("local")}
                  aria-describedby={`${id}-ai-footnote`}
                />
                <span className="create-radio__label">Local models only*</span>
                <span className="create-radio__help">Nothing leaves our servers.</span>
              </label>
              <p id={`${id}-ai-footnote`} className="create-hint">
                * Local models run on our servers, do not use generative AI, and do not send your picture to any external
                service. Some tasks must then be done by hand.
              </p>
            </fieldset>

            <fieldset className="create-fieldset">
              <legend className="create-label">Original image</legend>
              <label className="create-radio">
                <input type="radio" name={`${id}-orig`} checked={original === "discard"} onChange={() => setOriginal("discard")} />
                <span className="create-radio__label">Discard it after reading</span>
              </label>
              <label className="create-radio">
                <input type="radio" name={`${id}-orig`} checked={original === "keep" || (original === "show" && !showAllowed)} onChange={() => setOriginal("keep")} />
                <span className="create-radio__label">Keep it privately{acct}</span>
                <span className="create-radio__help">Only you can see it. It is deleted when you delete the STEM image.</span>
              </label>
              <label className="create-radio">
                <input
                  type="radio"
                  name={`${id}-orig`}
                  checked={original === "show" && showAllowed}
                  aria-disabled={!showAllowed ? "true" : undefined}
                  aria-describedby={!showAllowed ? `${id}-show-why` : undefined}
                  onChange={() => showAllowed && setOriginal("show")}
                />
                <span className="create-radio__label">Show it on the shared page{acct}</span>
                <span id={`${id}-show-why`} className="create-radio__help">
                  {showAllowed
                    ? "Choose this only if you have the right to share the source image."
                    : "Only available when the STEM image is public or has a link."}
                </span>
              </label>
            </fieldset>

            <div className="create-actions">
              <button type="button" className="btn" disabled={busy} onClick={upload}>
                {busy ? "Working…" : "Upload"}
              </button>
            </div>

            {described && (
              <p className="create-hint" role="status">
                <strong>{described.chosen ? "Described image." : "Found: Described image."}</strong> {described.what ? `${described.what}. ` : ""}Pictures like this are
                described, not read. On the next page you write the alt text and long description, or ask the AI model to
                write a first version.{" "}
                {/* The picture and name go with the person, so nothing has to be chosen again. */}
                <Link to="/create" state={{ described: true, file, title: name.trim() || undefined }}>
                  Write the alt text and description
                </Link>
                .
              </p>
            )}
            <ReadingView file={file} busy={busy} status={status} error={statusIsError} makes={makes} />
          </form>
        )}
      </div>
    </div>
  );
}
