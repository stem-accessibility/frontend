import { useEffect, useId, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { circuitProblems, getCircuitOptions, modelDisplayName } from "../../circuits/circuits";
import {
  checkDeckFile,
  checkDeckLink,
  createDeckFromFile,
  createDeckFromLink,
  listDecks,
  type LectureDeck,
} from "../services/lectureDecks";
import { SHARING_OPTIONS } from "../../../lib/sharing";
import { logResearchEvent } from "../../../lib/logResearchEvent";
import "../components/lectureDecks.css";
import "../../../components/access-reps/styles/AccessibleTable.css";

const STAGE_TEXT: Record<LectureDeck["stage"], string> = {
  finding: "Finding circuits",
  boxes: "Checking boxes",
  review: "Reviewing",
  overview: "Ready to share",
};

/** Add a lecture's slides, or go back to a deck already started. */
export default function LectureDecksPage() {
  const id = useId();
  const navigate = useNavigate();
  const state = useLocation().state as { message?: string; file?: File } | null;
  const message = state?.message ?? "";
  // Arriving with a message (a deck was just deleted): start focus there, so it is read out and
  // focus doesn't sit on the page body.
  const messageRef = useRef<HTMLParagraphElement | null>(null);
  useEffect(() => {
    if (message) messageRef.current?.focus();
  }, [message]);
  const [source, setSource] = useState<"file" | "link">("file");
  const [title, setTitle] = useState("");
  // A PDF chosen on Upload is already selected here.
  const [file, setFile] = useState<File | null>(state?.file ?? null);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [decks, setDecks] = useState<LectureDeck[] | null>(null);
  const [listError, setListError] = useState("");
  const [model, setModel] = useState<string | null>(null);
  const [aiReady, setAiReady] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    listDecks()
      .then((d) => !cancelled && setDecks(d))
      .catch((e) => !cancelled && setListError(circuitProblems(e).join(" ")));
    getCircuitOptions()
      .then((o) => {
        if (cancelled) return;
        setAiReady(o.available);
        setModel(o.model);
      })
      .catch(() => !cancelled && setAiReady(false));
    return () => {
      cancelled = true;
    };
  }, []);

  const add = async () => {
    const why = source === "file" ? checkDeckFile(file) : checkDeckLink(url);
    if (why) {
      setError(why);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const deck =
        source === "file" ? await createDeckFromFile(file as File, title) : await createDeckFromLink(url, title);
      logResearchEvent({
        event_type: "Create_Lecture_Deck",
        editor_mode: "lecture_deck",
        success: true,
        event_data: { source_page: "LectureDecksPage", source: source, slide_count: deck.counts.slides },
      });
      navigate(`/lecture-decks/${encodeURIComponent(deck.deck_id)}`);
    } catch (e) {
      setError(circuitProblems(e).join(" "));
    } finally {
      setBusy(false);
    }
  };

  const sharingLabel = (s: string) => SHARING_OPTIONS.find((o) => o.value === s)?.label ?? s;

  return (
    <section className="deck-page" aria-labelledby={`${id}-h`}>
      <h1 id={`${id}-h`}>Lecture decks</h1>
      {message && (
        <p ref={messageRef} tabIndex={-1} role="status">
          {message}
        </p>
      )}
      <p className="deck-hint">
        Looks at each slide and extracts the image types and content.
      </p>

      <section className="deck-panel" aria-labelledby={`${id}-add`}>
        <h2 id={`${id}-add`}>Add slides</h2>
        <fieldset className="deck-panel__row">
          <legend>Where are the slides?</legend>
          <label className="create-radio">
            <input type="radio" name={`${id}-src`} checked={source === "file"} onChange={() => setSource("file")} />
            <span>A PDF on this computer</span>
          </label>
          <label className="create-radio">
            <input type="radio" name={`${id}-src`} checked={source === "link"} onChange={() => setSource("link")} />
            <span>A link (Google Slides, Google Drive, Dropbox, or a PDF)</span>
          </label>
        </fieldset>

        {source === "file" ? (
          <label className="deck-field">
            <span>PDF of the slides (up to 20 MB and 20 slides)</span>
            <input
              type="file"
              accept="application/pdf,.pdf"
              disabled={busy}
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setError("");
              }}
            />
          </label>
        ) : (
          <div className="deck-field">
            <label htmlFor={`${id}-link`}>Link to the slides</label>
            <input
              id={`${id}-link`}
              type="url"
              inputMode="url"
              value={url}
              disabled={busy}
              aria-describedby={`${id}-link-help`}
              onChange={(e) => {
                setUrl(e.target.value);
                setError("");
              }}
            />
            <p id={`${id}-link-help`} className="deck-hint" style={{ fontWeight: 400 }}>
              Anyone with the link must be able to view the slides. A linked deck can be checked for
              changes later.
            </p>
          </div>
        )}
        <label className="deck-field">
          <span>Title (optional)</span>
          <input value={title} disabled={busy} onChange={(e) => setTitle(e.target.value)} />
        </label>

        <p className="deck-hint" id={`${id}-dataflow`}>
          <strong>Where your slides go.</strong> The slides are stored with your account. To find and read
          circuits, each slide (and each box you draw) is sent to an AI model ({modelDisplayName(model)}, through
          OpenRouter). We set OpenRouter to use only providers that agree not to keep your data (zero data retention). Flowcharts, trees and linked lists are also sent to Google Cloud Vision to read their text; that is separate and is not covered by that setting. Even so, do not use slides with personal or confidential information.
        </p>
        {aiReady === false && (
          <p className="deck-warning">
            Finding and reading images and diagrams isn&apos;t set up on this server. You can still add slides, draw
            boxes and enter each diagram or image by hand.
          </p>
        )}
        <div className="deck-panel__row">
          <button type="button" className="btn" onClick={add} disabled={busy} aria-describedby={`${id}-dataflow`}>
            {busy ? "Adding the slides…" : "Add the slides"}
          </button>
        </div>
        {busy && <p role="status">Rendering the slides. A long deck can take a minute.</p>}
        {error && (
          <p role="alert" className="deck-warning">
            {error}
          </p>
        )}
      </section>

      <section aria-labelledby={`${id}-list`}>
        <h2 id={`${id}-list`}>Your lecture decks</h2>
        {listError && <p role="alert">{listError}</p>}
        {decks === null && !listError && <p role="status">Loading your decks…</p>}
        {decks?.length === 0 && <p>No lecture decks yet.</p>}
        {decks && decks.length > 0 && (
          <table className="styled-table">
            <caption>Your lecture decks, newest first</caption>
            <thead>
              <tr>
                <th scope="col">Deck</th>
                <th scope="col">Slides</th>
                <th scope="col">Circuits confirmed</th>
                <th scope="col">Where you are</th>
                <th scope="col">Who can see it</th>
              </tr>
            </thead>
            <tbody>
              {decks.map((d) => (
                <tr key={d.deck_id}>
                  <th scope="row">
                    <Link to={`/lecture-decks/${encodeURIComponent(d.deck_id)}`}>{d.title || "Untitled deck"}</Link>
                  </th>
                  <td>{d.counts.slides}</td>
                  <td>
                    {d.counts.confirmed} of {d.counts.diagrams}
                  </td>
                  <td>{STAGE_TEXT[d.stage] ?? d.stage}</td>
                  <td>{sharingLabel(d.sharing)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </section>
  );
}
