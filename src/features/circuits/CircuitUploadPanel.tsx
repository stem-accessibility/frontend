import { useEffect, useId, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ApiError, apiFetch } from "../../lib/api";
import { logResearchEvent } from "../../lib/logResearchEvent";
import { clearLatestDiagramCache } from "../../lib/editorCache";
import { IMAGE_SHARING_HELP, type Sharing } from "../../lib/sharing";
import { isStopped, modelDisplayName, pollJob, startCircuitRead } from "./circuits";
import type { CircuitOptions, CircuitResult } from "./circuit";
import UploadJobStatus from "../../components/upload/UploadJobStatus";

const ACCEPT = "image/png,image/jpeg,image/webp,image/gif";
const ACCEPTED = new Set(ACCEPT.split(","));

function readAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("Failed to read the picture."));
    reader.readAsDataURL(file);
  });
}

function megabytes(bytes: number) {
  return `${Math.round((bytes / (1024 * 1024)) * 10) / 10} MB`;
}

type Props = {
  name: string;
  sharing: Sharing;
  options: CircuitOptions;
  /** A picture chosen earlier (by the type finder), so it does not have to be chosen again. */
  initialFile?: File | null;
};

/**
 * Create a circuit from a picture: read it with the AI model, save it as a STEM image, open the
 * editor. Shown on the create page only to someone signed in, when the server can read circuits.
 */
export default function CircuitUploadPanel({ name, sharing, options, initialFile }: Props) {
  const id = useId();
  const navigate = useNavigate();
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState("");
  const [keepImage, setKeepImage] = useState(true);
  const [imagePublic, setImagePublic] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [statusIsError, setStatusIsError] = useState(false);
  const [jobId, setJobId] = useState<number | null>(null);
  const model = modelDisplayName(options.model);

  // Leaving the page stops waiting for a read, and a read that finishes after that is dropped: it
  // must not save a circuit or move someone who has gone elsewhere to the editor.
  const leftRef = useRef<AbortController | null>(null);
  useEffect(() => {
    const left = new AbortController();
    leftRef.current = left;
    return () => left.abort();
  }, []);

  function choose(next: File | null) {
    setFile(null);
    setFileError("");
    if (!next) return;
    if (!ACCEPTED.has(next.type)) {
      setFileError(`${next.name} is not a PNG, JPEG, WebP or GIF picture. Choose one of those.`);
      return;
    }
    if (options.max_image_bytes && next.size > options.max_image_bytes) {
      setFileError(
        `${next.name} is ${megabytes(next.size)}. Pictures of circuits can be up to ${megabytes(options.max_image_bytes)}; choose a smaller one or crop it.`
      );
      return;
    }
    setFile(next);
  }

  // The picture the finder looked at is checked like one chosen here.
  useEffect(() => {
    if (initialFile) choose(initialFile);
    // choose() only reads `options`, which does not change while the panel is open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFile]);

  async function read() {
    if (!file || !name.trim() || busy) return;
    const signal = leftRef.current?.signal;
    setBusy(true);
    setStatusIsError(false);
    setStatus("Uploading the picture…");
    setJobId(null);
    try {
      const job = await startCircuitRead(file);
      setJobId(job);
      setStatus("Reading the circuit. This usually takes under a minute…");
      const result = await pollJob<CircuitResult>(job, { signal });
      if (signal?.aborted) return;

      setStatus("Saving…");
      const imageDataUrl = keepImage ? await readAsDataUrl(file) : null;
      const created = await apiFetch<{ flowchart_id: string }>("/flowcharts", {
        method: "POST",
        json: {
          json_data: result.json_data,
          title: name.trim(),
          summary: result.summary,
          short_alt: result.short_alt,
          flowchart_type: "circuit",
          sharing,
          ...(imageDataUrl ? { image_data_url: imageDataUrl, image_mime: file.type } : {}),
          image_public: keepImage && imagePublic,
        },
        signal,
      });
      logResearchEvent({
        event_type: "Create_Circuit",
        editor_mode: "image",
        flowchart_id: created.flowchart_id,
        success: true,
        event_data: {
          source_page: "CreatePage",
          diagram_type: "circuit",
          upload_job_id: job,
          gate_count: result.json_data.circuit.netlist.gates.length,
          warning_count: result.warnings.length,
          sharing,
        },
      });
      clearLatestDiagramCache();
      if (signal?.aborted) return;
      navigate(`/editor/${encodeURIComponent(created.flowchart_id)}`, {
        state: { circuitWarnings: result.warnings },
      });
    } catch (e) {
      if (isStopped(e) || signal?.aborted) return;
      const message = e instanceof ApiError ? e.detail : e instanceof Error ? e.message : String(e);
      logResearchEvent({
        event_type: "Circuit_Processing_Failed",
        editor_mode: "image",
        success: false,
        event_data: { source_page: "CreatePage", error_message: message },
      });
      // The server's errors are written for people ("This picture doesn't look like a logic circuit").
      setStatus(message || "We couldn’t read that circuit. Please try again.");
      setStatusIsError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="create-panel" aria-label="Upload a picture of a circuit">
      <div className="create-field">
        <label className="create-label" htmlFor={`${id}-file`}>
          Picture of a logic circuit
        </label>
        <input
          id={`${id}-file`}
          type="file"
          accept={ACCEPT}
          disabled={busy}
          aria-describedby={`${id}-file-help`}
          onChange={(e) => choose(e.target.files?.[0] ?? null)}
        />
        <p className="create-hint" id={`${id}-file-help`}>
          A PNG, JPEG, WebP or GIF picture of logic gates or blocks joined by wires: printed,
          hand-drawn, or a photo of a slide.
        </p>
        {file && (
          <p className="create-hint" aria-live="polite">
            Selected: <strong>{file.name}</strong>
          </p>
        )}
        {fileError && (
          <p role="alert" className="create-why">
            {fileError}
          </p>
        )}
      </div>

      <label className="create-check">
        <input
          type="checkbox"
          checked={keepImage}
          onChange={(e) => setKeepImage(e.target.checked)}
          disabled={busy}
          aria-describedby={`${id}-keep-help`}
        />
        <span>
          <strong>Keep the original picture with this STEM image.</strong>
          <span id={`${id}-keep-help`} className="create-hint">
            {" "}
            So you can compare it while checking the circuit. Only you can see it unless you choose to
            show it on the shared page, and it is deleted when you delete the STEM image.
          </span>
        </span>
      </label>

      {sharing !== "private" && keepImage && (
        <label className="create-check">
          <input
            type="checkbox"
            checked={imagePublic}
            onChange={(e) => setImagePublic(e.target.checked)}
            disabled={busy}
          />
          <span>
            <strong>Show the source picture on the shared page.</strong>
            <span className="create-hint"> {IMAGE_SHARING_HELP}</span>
          </span>
        </label>
      )}

      <p className="create-hint" id={`${id}-dataflow`}>
        <strong>Where your picture goes.</strong> To read the circuit we send the picture to an AI
        model ({model}, through OpenRouter). We set OpenRouter to use only providers that agree not to keep your data (zero data retention). Even so, do not upload a picture with
        personal or confidential information. The AI model can
        misread a wire or a gate, so check the circuit in the editor before you share it.
      </p>

      <div className="create-actions">
        <button
          type="button"
          className="btn"
          disabled={!file || busy}
          aria-describedby={`${id}-dataflow`}
          onClick={read}
        >
          {busy ? "Reading…" : "Read the circuit"}
        </button>
      </div>
      {!file && !busy && !fileError && <p className="create-why">Choose a picture to continue.</p>}

      <UploadJobStatus busy={busy} status={status} jobId={jobId} error={statusIsError} />
    </section>
  );
}
