import { useEffect, useId, useRef, useState } from "react";
import { ApiError } from "../../lib/api";
import { isStopped } from "../circuits/circuits";
import { classifyImage, FINDABLE_ACCEPT, FINDABLE_MIME, type FoundImage } from "./classify";

type Props = {
  /** The picture and what the model said it is. Called once per press of "Find the type". */
  onFound: (file: File, found: FoundImage) => void;
  /** Called when the person gives up on finding it and wants to pick the type themselves. */
  onChooseMyself?: () => void;
};

/**
 * "Find the type for me": choose a picture, see where it would go, and press a button to send it
 * to the AI model to be looked at. Nothing is sent until the button is pressed, and the button
 * is the agreement: it is asked again for every picture and never remembered.
 */
export default function TypeFinder({ onFound, onChooseMyself }: Props) {
  const id = useId();
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Leaving the page stops waiting, and an answer that arrives after that is dropped.
  const leftRef = useRef<AbortController | null>(null);
  useEffect(() => {
    const left = new AbortController();
    leftRef.current = left;
    return () => left.abort();
  }, []);

  function choose(next: File | null) {
    setFile(null);
    setFileError("");
    setError("");
    if (!next) return;
    if (!FINDABLE_MIME.includes(next.type)) {
      setFileError(`${next.name} is not a PNG, JPEG or WebP picture. Choose one of those.`);
      return;
    }
    setFile(next);
  }

  async function find() {
    if (!file || busy) return;
    const signal = leftRef.current?.signal;
    setBusy(true);
    setError("");
    try {
      const found = await classifyImage(file, { signal });
      if (signal?.aborted) return;
      onFound(file, found);
    } catch (e) {
      if (isStopped(e) || signal?.aborted) return;
      // The server's messages are written for people ("choose the type yourself").
      setError(
        (e instanceof ApiError ? e.detail : e instanceof Error ? e.message : "") ||
          "We couldn't look at that picture. Please try again, or choose the type yourself."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="create-panel" aria-label="Find the type from a picture">
      <div className="create-field">
        <label className="create-label" htmlFor={`${id}-file`}>
          Picture
        </label>
        <input
          id={`${id}-file`}
          type="file"
          accept={FINDABLE_ACCEPT}
          disabled={busy}
          aria-describedby={`${id}-file-help`}
          onChange={(e) => choose(e.target.files?.[0] ?? null)}
        />
        <p className="create-hint" id={`${id}-file-help`}>
          A PNG, JPEG or WebP picture of a flowchart, a tree, a list, a logic circuit, a chart, or anything
          else that needs a text alternative.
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

      <p className="create-hint" id={`${id}-notice`}>
        <strong>Where your picture goes.</strong> To find out what kind of figure this is, we send the
        picture to an AI model, through OpenRouter. We set OpenRouter to use only providers that agree not
        to keep your data (zero data retention). Even so, do not use a picture with personal or
        confidential information. Pressing the button is your agreement, and it is asked again for every
        picture. Nothing else is sent until you read it: the next step tells you where it goes. To skip
        this, choose the type yourself.
      </p>

      <div className="create-actions">
        <button type="button" className="btn" disabled={!file || busy} aria-describedby={`${id}-notice`} onClick={find}>
          {busy ? "Looking at the picture…" : "Find the type"}
        </button>
        {onChooseMyself && (
          <button type="button" className="btn btn--outline" disabled={busy} onClick={onChooseMyself}>
            Choose the type myself
          </button>
        )}
      </div>
      {!file && !busy && !fileError && <p className="create-why">Choose a picture to continue.</p>}

      <p role="status" aria-live="polite" className="create-hint">
        {busy ? "Looking at the picture. This usually takes a few seconds." : ""}
      </p>
      {error && (
        <p role="alert" className="create-error">
          {error}
        </p>
      )}
    </section>
  );
}
