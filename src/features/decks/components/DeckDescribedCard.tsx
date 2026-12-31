// One box on a slide that is a picture, table, equation or other figure that is described, not read: its
// crop beside a title, alt text and long description, with "Write it for me", and Confirm.
import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import DescribedFields from "../../../components/editor/DescribedFields";
import { dataUrlToFile } from "../../create/writeDescription";
import {
  MISSING_LABEL,
  confirmDiagram,
  cropBox,
  describeBox,
  diagramImage,
  getDiagram,
  missingParts,
  updateDiagram,
  type DeckDiagram,
} from "../services/lectureDecks";
import { kindLabel } from "../services/figureKinds";
import "./lectureDecks.css";

type Props = {
  deckId: string;
  diagram: DeckDiagram;
  /** Its number on the slide, for headings ("box 2"). */
  number: number;
  /** The id of the sentence on the page that says where the pictures go. */
  noteId: string;
  onChanged: (d: DeckDiagram) => void;
};

const problem = (e: unknown) => {
  const raw = e instanceof Error ? e.message : "";
  return raw.replace(/^\d{3}[^:]*:\s*/, "") || "Something went wrong. Please try again.";
};

export default function DeckDescribedCard({ deckId, diagram, number, noteId, onChanged }: Props) {
  const id = useId();
  const [title, setTitle] = useState("");
  const [alt, setAlt] = useState("");
  const [long, setLong] = useState("");
  const [saved, setSaved] = useState({ title: "", alt: "", long: "" });
  const [reviewed, setReviewed] = useState(diagram.reviewed);
  const [confirmedId, setConfirmedId] = useState<string | null>(diagram.flowchart_id);
  const [crop, setCrop] = useState<string | null>(null);
  const [picture, setPicture] = useState<File | null>(null);
  const [working, setWorking] = useState("");
  const [status, setStatus] = useState("");
  const [problems, setProblems] = useState<string[]>([]);
  const [altError, setAltError] = useState<string | null>(null);
  const altRef = useRef<HTMLTextAreaElement>(null);
  // Words the person is typing must survive a reload caused by "Write all" finishing elsewhere.
  const editedRef = useRef(false);
  const changed = title !== saved.title || alt !== saved.alt || long !== saved.long;
  editedRef.current = changed;

  const version = `${diagram.status}|${diagram.has_result}|${diagram.has_crop}`;
  useEffect(() => {
    let cancelled = false;
    getDiagram(deckId, diagram.diagram_id)
      .then((full) => {
        if (cancelled || editedRef.current) return;
        const r = { title: full.result?.title ?? "", alt: full.result?.short_alt ?? "", long: full.result?.summary ?? "" };
        setTitle(r.title);
        setAlt(r.alt);
        setLong(r.long);
        setSaved(r);
        setReviewed(full.reviewed);
      })
      .catch(() => undefined);
    (async () => {
      try {
        // The picture is made when it is first needed (no model is used).
        if (!diagram.has_crop) await cropBox(deckId, diagram.diagram_id);
        const url = await diagramImage(deckId, diagram.diagram_id);
        if (cancelled) return;
        setCrop(url);
        setPicture(dataUrlToFile(url, "box.png"));
      } catch {
        if (!cancelled) setCrop(null);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deckId, diagram.diagram_id, version]);

  const keep = async () => {
    setWorking("save");
    setProblems([]);
    try {
      const full = await updateDiagram(deckId, diagram.diagram_id, { title, short_alt: alt, summary: long });
      setSaved({ title, alt, long });
      onChanged(full);
      setStatus("Saved.");
      return true;
    } catch (e) {
      setProblems([`Not saved: ${problem(e)}`]);
      return false;
    } finally {
      setWorking("");
    }
  };

  const confirm = async () => {
    if (!alt.trim()) {
      setAltError("Write the alt text before you confirm.");
      altRef.current?.focus();
      return;
    }
    if (changed && !(await keep())) return;
    setWorking("confirm");
    setProblems([]);
    try {
      const r = await confirmDiagram(deckId, diagram.diagram_id);
      setConfirmedId(r.flowchart_id);
      setStatus(r.created ? "Saved as its own STEM image." : "Its STEM image was updated.");
      onChanged(r.diagram);
    } catch (e) {
      const missing = missingParts(e);
      if (missing) setProblems(missing.map((m) => `Missing ${MISSING_LABEL[m] ?? m}.`));
      else setProblems([`Not confirmed: ${problem(e)}`]);
    } finally {
      setWorking("");
    }
  };

  const check = async (next: boolean) => {
    setReviewed(next);
    try {
      onChanged(await updateDiagram(deckId, diagram.diagram_id, { reviewed: next }));
    } catch (e) {
      setReviewed(!next);
      setProblems([`Not saved: ${problem(e)}`]);
    }
  };

  const confirmed = diagram.status === "confirmed";
  const heading = `Slide ${diagram.page}, box ${number}: ${kindLabel(diagram.kind)}${diagram.what ? `, ${diagram.what}` : ""}`;

  return (
    <article className="deck-card" aria-labelledby={`${id}-h`}>
      <h3 id={`${id}-h`}>{heading}</h3>
      <p className="deck-card__status">
        {confirmed ? "Confirmed: saved as its own STEM image." : "Write the alt text and description, check them against the slide, then confirm."}
        {reviewed && !confirmed ? " Marked as checked." : ""}
      </p>
      {diagram.stale && (
        <p className="deck-warning" role="note">
          The slide changed after this box was set up. Check it against the new slide.
        </p>
      )}
      <div className="deck-card__body">
        {crop ? (
          <figure className="deck-card__crop">
            <img src={crop} alt={`The box on slide ${diagram.page}, as cut from the slide.`} />
            <figcaption>From the slide</figcaption>
          </figure>
        ) : (
          <p className="deck-hint">Getting the picture…</p>
        )}
        <div className="deck-card__fields">
          <label className="deck-field">
            <span>Title</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} />
          </label>
          <DescribedFields
            id={id}
            altText={alt}
            onAltText={setAlt}
            longText={long}
            onLongText={setLong}
            altRef={altRef}
            altError={altError}
            onAltTyped={() => setAltError(null)}
            picture={picture}
            describe={(signal) => describeBox(deckId, diagram.diagram_id, { signal })}
            noteId={noteId}
            noPictureReason="Getting the picture for this box."
            signedIn
            onNeedAccount={() => undefined}
            nextStep="Confirm"
            sourcePage="DeckDescribedCard"
            saveStatus={status}
          />
          <div className="deck-card__actions">
            <label className="create-check">
              <input type="checkbox" checked={reviewed} onChange={(e) => void check(e.target.checked)} disabled={!!working} />
              <span>I checked this against the slide</span>
            </label>
            <button type="button" className="btn btn--outline" onClick={() => void keep()} aria-disabled={!changed || !!working || undefined}>
              Save words
            </button>
            <button type="button" className="btn" onClick={() => void confirm()} aria-disabled={!!working || undefined}>
              {confirmed ? "Update its STEM image" : "Confirm"}
            </button>
            {confirmedId && <Link to={`/flowchart/${encodeURIComponent(confirmedId)}`}>Open it</Link>}
          </div>
          {problems.length > 0 && (
            <div role="alert" className="deck-warning">
              <ul>
                {problems.map((p, i) => (
                  <li key={i}>{p}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
