// The words of a described image: Alt text, Long description, and "Write it for me". Used by Create (a new
// one) and by the edit page (a saved one), so the wording and behaviour are the same in both.
import { useEffect, useRef, useState, type RefObject } from "react";
import { writeDescription, writeProblem, type WrittenDescription } from "../../features/create/writeDescription";
import { isStopped } from "../../features/circuits/circuits";
import { logResearchEvent } from "../../lib/logResearchEvent";

type Props = {
  id: string;
  altText: string;
  onAltText: (v: string) => void;
  longText: string;
  onLongText: (v: string) => void;
  altRef: RefObject<HTMLTextAreaElement | null>;
  /** The message under Alt text when it is missing, else null. */
  altError: string | null;
  /** Called when Alt text is typed in, so the page can clear that message. */
  onAltTyped?: () => void;
  /** The picture to look at. Null when there is none. */
  picture: File | null;
  /** When there is no picture and none can be chosen here: why Write it for me is unavailable. */
  noPictureReason?: string;
  signedIn: boolean;
  /** Not signed in: where the person goes to sign up. */
  onNeedAccount: () => void;
  /** No picture yet and one can be chosen here: take the person to it. */
  onNeedPicture?: () => void;
  /** Ask for the words some other way than sending `picture` (for a lecture deck box, which has its own route). */
  describe?: (signal: AbortSignal) => Promise<WrittenDescription>;
  /** The id of a sentence elsewhere on the page that already says where the picture goes. When given, the
   *  sentence is not repeated here, and the button is described by that one. */
  noteId?: string;
  /** What to say after the words are written. */
  nextStep: string;
  sourcePage: string;
  /** A line about saving, announced in the same status region as the writing status. */
  saveStatus?: string;
};

export default function DescribedFields(p: Props) {
  const { id, altText, longText, altRef, picture } = p;
  const [writeState, setWriteState] = useState<"idle" | "working" | "done" | "kept">("idle");
  const [writeFailure, setWriteFailure] = useState("");
  const [held, setHeld] = useState<WrittenDescription | null>(null);
  const writeRun = useRef(0);
  const writeAbort = useRef<AbortController | null>(null);
  const replaceRef = useRef<HTMLButtonElement>(null);
  useEffect(() => () => writeAbort.current?.abort(), []);
  // An answer for the old picture is not for a new one.
  useEffect(() => {
    writeRun.current += 1;
    writeAbort.current?.abort();
    setHeld(null);
    setWriteFailure("");
    setWriteState("idle");
  }, [picture]);

  // Alt text the person already wrote is never replaced: Write it for me fills it only when it is empty. The
  // long description is written even when alt text is there; if one is already there, the person is asked.
  function fillAlt(w: WrittenDescription) {
    if (!altText.trim()) {
      p.onAltText(w.short_alt);
      p.onAltTyped?.();
    }
  }

  function fillLong(w: WrittenDescription, focusAlt = false) {
    p.onLongText(w.summary);
    setHeld(null);
    setWriteState("done");
    setTimeout(
      () => (focusAlt ? altRef.current : (document.getElementById(`${id}-long`) as HTMLTextAreaElement | null))?.focus(),
      0
    );
  }

  async function writeForMe() {
    if (writeState === "working") return;
    if (!picture && !p.describe && p.noPictureReason) return;
    if (!p.signedIn) {
      p.onNeedAccount();
      return;
    }
    if (!picture && !p.describe) {
      p.onNeedPicture?.();
      return;
    }
    setWriteFailure("");
    setHeld(null);
    setWriteState("working");
    const run = ++writeRun.current;
    const ask = new AbortController();
    writeAbort.current = ask;
    try {
      const written = p.describe ? await p.describe(ask.signal) : await writeDescription(picture!, { signal: ask.signal });
      if (run !== writeRun.current) return;
      logResearchEvent({
        event_type: "Write_Description",
        editor_mode: "image",
        success: true,
        event_data: { source_page: p.sourcePage, file_type: picture?.type ?? "image/png" },
      });
      const altWasEmpty = !altText.trim();
      fillAlt(written);
      if (longText.trim()) {
        // Never overwrite the person's own words without asking.
        setHeld(written);
        setWriteState("idle");
        setTimeout(() => replaceRef.current?.focus(), 0);
      } else {
        fillLong(written, altWasEmpty);
      }
    } catch (e) {
      if (run !== writeRun.current || isStopped(e)) return;
      setWriteState("idle");
      setWriteFailure(writeProblem(e));
    }
  }

  const unavailable = !picture && !p.describe && !!p.noPictureReason;
  return (
    <>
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
          aria-invalid={p.altError ? true : undefined}
          aria-describedby={`${id}-alt-hint${p.altError ? ` ${id}-alt-error` : ""}`}
          onChange={(e) => {
            p.onAltText(e.target.value);
            p.onAltTyped?.();
          }}
        />
        <p id={`${id}-alt-hint`} className="create-hint">
          One or two sentences saying what the picture shows.
        </p>
        {p.altError && (
          <p id={`${id}-alt-error`} className="create-error">
            {p.altError}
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
          onChange={(e) => p.onLongText(e.target.value)}
          aria-describedby={`${id}-long-hint`}
        />
        <p id={`${id}-long-hint`} className="create-hint">
          The full explanation, in Markdown.
        </p>
        <details className="deck-more">
          <summary>Formatting tips</summary>
          <p>Write math between dollar signs, for example $a^2 + b^2 = c^2$.</p>
        </details>
      </div>

      <div className="create-field">
        {!p.noteId && (
          <p id={`${id}-write-note`} className="create-hint">
            "Write it for me" sends your picture to an AI model, through OpenRouter, which is set to use only providers that
            keep no data (zero data retention). These providers are not FERPA approved. Do not use a picture with personal
            or confidential information.
          </p>
        )}
        {unavailable && (
          <p id={`${id}-write-why`} className="create-hint">
            {p.noPictureReason}
          </p>
        )}
        <div>
          <button
            type="button"
            className="btn btn--outline"
            onClick={() => void writeForMe()}
            aria-disabled={writeState === "working" || unavailable || undefined}
            aria-describedby={`${p.noteId ?? `${id}-write-note`}${unavailable ? ` ${id}-write-why` : ""}`}
          >
            Write it for me
          </button>
        </div>
        {held && (
          <div role="group" aria-labelledby={`${id}-replace-q`} className="create-replace">
            <p id={`${id}-replace-q`}>Replace your long description with the new one? Your alt text is kept.</p>
            <button ref={replaceRef} type="button" className="btn" onClick={() => fillLong(held)}>
              Replace
            </button>{" "}
            <button
              type="button"
              className="btn btn--outline"
              onClick={() => {
                setHeld(null);
                setWriteState("kept");
                setTimeout(() => (document.getElementById(`${id}-long`) as HTMLTextAreaElement | null)?.focus(), 0);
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
            ? `Written. Check it against your picture, then ${p.nextStep}.`
            : writeState === "kept"
            ? "Kept your long description."
            : p.saveStatus ?? ""}
        </p>
        {writeFailure && (
          <p role="alert" className="create-error">
            {writeFailure}
          </p>
        )}
      </div>
    </>
  );
}
