import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { circuitOf, descriptionMarkdown } from "../../lib/circuitData";
import { circuitProblems } from "../../services/circuits";
import {
  MISSING_LABEL,
  confirmDiagram,
  diagramImage,
  getDiagram,
  missingParts,
  updateDiagram,
  type DeckDiagram,
  type DeckDiagramDetail,
} from "../../services/lectureDecks";
import type { Netlist } from "../../types/circuit";
import RepresentationBrowser from "../access-reps/RepresentationBrowser";
import "./lectureDecks.css";

const EMPTY_NETLIST: Netlist = {
  is_logic_circuit: true,
  title: null,
  inputs: ["A", "B"],
  gates: [{ id: "G1", type: "AND", inputs: ["A", "B"] }],
  outputs: [{ name: "Y", source: "G1" }],
  source_style: "slide_photo",
  confidence: 1,
  notes: [],
};

const STATUS_TEXT: Record<DeckDiagram["status"], string> = {
  draft: "Not read yet.",
  processing: "Reading the circuit…",
  done: "Read. Check it, then confirm.",
  error: "Reading failed.",
  confirmed: "Confirmed: saved as its own STEM image.",
};

type Props = {
  deckId: string;
  diagram: DeckDiagram;
  /** Its number on the slide, for headings ("box 2"). */
  number: number;
  /** A read started from the page (Read all): show it as busy. */
  busy?: boolean;
  onChanged: (d: DeckDiagram) => void;
  /** Ask the page to read this box (so Read all and this button share one queue). */
  onRead: (d: DeckDiagram) => Promise<void>;
};

/** One box on a slide: what was read, the TA's corrections, and Confirm. */
export default function DeckReviewCard({ deckId, diagram, number, busy, onChanged, onRead }: Props) {
  const id = useId();
  const [detail, setDetail] = useState<DeckDiagramDetail | null>(null);
  const [crop, setCrop] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [shortAlt, setShortAlt] = useState("");
  const [summary, setSummary] = useState("");
  const [netlistText, setNetlistText] = useState("");
  // Unsaved corrections to the text and to the netlist. Refs too, so a reading that comes back
  // while the TA is typing doesn't overwrite what they typed.
  const [edited, setEditedState] = useState(false);
  const editedRef = useRef(false);
  const setEdited = (v: boolean) => {
    editedRef.current = v;
    setEditedState(v);
  };
  const netlistEditedRef = useRef(false);
  // After a hand edit of the netlist, the alt text and description still describe the old circuit.
  const [descriptionStale, setDescriptionStale] = useState(false);
  const [working, setWorking] = useState("");
  const [status, setStatus] = useState("");
  const [problems, setProblems] = useState<string[]>([]);
  const [confirmed, setConfirmed] = useState<string | null>(diagram.flowchart_id);

  const d = detail ?? diagram;
  const circuit = circuitOf(detail?.result?.json_data);
  const reading = busy || d.status === "processing" || working === "read";

  // Load the full result whenever what was read changes. Ticking "I checked this circuit" is not
  // a change to what was read, so it is not part of this: it used to reload the card and drop
  // unsaved corrections.
  const version = `${diagram.status}|${diagram.attempts}|${diagram.has_result}`;
  useEffect(() => {
    let cancelled = false;
    getDiagram(deckId, diagram.diagram_id)
      .then((full) => {
        if (cancelled) return;
        setDetail(full);
        if (editedRef.current) {
          setStatus("A new reading came back. Your unsaved corrections were kept: save them to keep them.");
        } else {
          setTitle(full.result?.title ?? "");
          setShortAlt(full.result?.short_alt ?? "");
          setSummary(full.result?.summary ?? "");
        }
        if (!netlistEditedRef.current) {
          const c = circuitOf(full.result?.json_data);
          setNetlistText(c ? JSON.stringify(c.netlist, null, 2) : "");
        }
      })
      .catch(() => !cancelled && setDetail(null));
    if (diagram.has_crop) {
      diagramImage(deckId, diagram.diagram_id)
        .then((url) => !cancelled && setCrop(url))
        .catch(() => !cancelled && setCrop(null));
    }
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deckId, diagram.diagram_id, version]);

  const fail = (e: unknown, what: string) => {
    setStatus("");
    setProblems([`${what}: ${circuitProblems(e).join(" ")}`]);
  };

  const read = async () => {
    setWorking("read");
    setProblems([]);
    setStatus("Reading the circuit. This usually takes under a minute…");
    try {
      await onRead(d);
      setStatus("Read. Check what was read below.");
    } catch (e) {
      fail(e, "Reading failed");
    } finally {
      setWorking("");
    }
  };

  const saveText = async (extra: { json_data?: unknown } = {}) => {
    setWorking("save");
    setProblems([]);
    try {
      const full = await updateDiagram(deckId, d.diagram_id, { title, short_alt: shortAlt, summary, ...extra });
      setDetail(full);
      const c = circuitOf(full.result?.json_data);
      if (c) setNetlistText(JSON.stringify(c.netlist, null, 2));
      netlistEditedRef.current = false;
      setEdited(false);
      setStatus("Saved your corrections.");
      onChanged(full);
      return full;
    } catch (e) {
      fail(e, "Not saved");
      return null;
    } finally {
      setWorking("");
    }
  };

  const saveNetlist = async () => {
    let netlist: Netlist;
    try {
      netlist = JSON.parse(netlistText);
    } catch (e) {
      setProblems([`The netlist isn't valid JSON: ${e instanceof Error ? e.message : String(e)}`]);
      return;
    }
    const saved = await saveText({
      json_data: { circuit: { netlist, ...(circuit ? { description: circuit.description } : {}) } },
    });
    if (saved) setDescriptionStale(true);
  };

  const setReviewed = async (reviewed: boolean) => {
    try {
      const full = await updateDiagram(deckId, d.diagram_id, { reviewed });
      setDetail(full);
      onChanged(full);
    } catch (e) {
      fail(e, "Not saved");
    }
  };

  const confirm = async () => {
    if (edited && !(await saveText())) return;
    setWorking("confirm");
    setProblems([]);
    try {
      const r = await confirmDiagram(deckId, d.diagram_id);
      setConfirmed(r.flowchart_id);
      setStatus(r.created ? "Saved as its own STEM image." : "Its STEM image was updated.");
      onChanged(r.diagram);
    } catch (e) {
      const missing = missingParts(e);
      if (missing) setProblems(missing.map((m) => `Missing ${MISSING_LABEL[m] ?? m}.`));
      else fail(e, "Not confirmed");
    } finally {
      setWorking("");
    }
  };

  const fillFromCircuit = () => {
    if (!circuit) return;
    if (!shortAlt.trim()) setShortAlt(circuit.description.short_alt);
    if (!summary.trim()) setSummary(descriptionMarkdown(circuit.description));
    if (!title.trim() && circuit.netlist.title) setTitle(circuit.netlist.title);
    setEdited(true);
  };

  const heading = `Slide ${d.page}, box ${number}${d.title ? `: ${d.title}` : ""}`;

  return (
    <article className="deck-card" aria-labelledby={`${id}-h`}>
      <h3 id={`${id}-h`}>{heading}</h3>
      <p className="deck-card__status">
        {reading ? STATUS_TEXT.processing : STATUS_TEXT[d.status]}
        {d.status === "error" && d.error ? ` ${d.error}` : ""}
        {d.reviewed && d.status !== "confirmed" ? " Marked as checked." : ""}
      </p>
      {d.stale && (
        <p className="deck-warning" role="note">
          The slide changed after this box was read. Read it again or check it against the new slide.
        </p>
      )}

      <div className="deck-card__body">
        {crop && (
          <figure className="deck-card__crop">
            <img src={crop} alt={`The box on slide ${d.page}, as cut from the slide.`} />
            <figcaption>From the slide</figcaption>
          </figure>
        )}

        <div className="deck-card__fields">
          <div className="deck-card__actions">
            {d.status !== "confirmed" && (
              <button
                type="button"
                className={d.has_result ? "btn btn--outline" : "btn"}
                onClick={read}
                disabled={reading || !!working || d.attempts_left <= 0}
                aria-describedby={`${id}-tries`}
              >
                {d.has_result || d.status === "error" ? "Read again" : "Read this box"}
              </button>
            )}
            <span id={`${id}-tries`} className="deck-hint">
              {d.attempts_left > 0
                ? `${d.attempts_left} ${d.attempts_left === 1 ? "read" : "reads"} left for this box.`
                : "No reads left for this box. Correct the netlist by hand, or move the box to start again."}
            </span>
          </div>

          {(detail?.result || d.status === "error") && (
            <>
              {descriptionStale && (
                <p className="deck-warning" role="note">
                  You changed the netlist, so the alt text and long description may still describe the old
                  circuit. Check them before you confirm.
                </p>
              )}
              <label className="deck-field">
                <span>Title</span>
                <input
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setEdited(true);
                  }}
                />
              </label>
              <label className="deck-field">
                <span>Alt text</span>
                <textarea
                  rows={2}
                  value={shortAlt}
                  onChange={(e) => {
                    setShortAlt(e.target.value);
                    setEdited(true);
                    setDescriptionStale(false);
                  }}
                />
              </label>
              <label className="deck-field">
                <span>Long description (Markdown, one ## heading per section)</span>
                <textarea
                  rows={6}
                  value={summary}
                  onChange={(e) => {
                    setSummary(e.target.value);
                    setEdited(true);
                    setDescriptionStale(false);
                  }}
                />
              </label>
              <div className="deck-card__actions">
                <button type="button" className="btn btn--outline" onClick={() => void saveText()} disabled={!edited || !!working}>
                  Save corrections
                </button>
                {circuit && (!shortAlt.trim() || !summary.trim()) && (
                  <button type="button" className="btn btn--outline" onClick={fillFromCircuit}>
                    Fill in the empty text from the circuit
                  </button>
                )}
              </div>

              <details>
                <summary>{circuit ? "Correct the circuit (netlist)" : "Enter the circuit by hand (netlist)"}</summary>
                <p className="deck-hint">
                  The circuit as data: inputs, each gate or block with the signals into it, and outputs.
                  Every view is rebuilt from it when you save.
                </p>
                {!circuit && !netlistText && (
                  <button
                    type="button"
                    className="btn btn--outline"
                    onClick={() => {
                      netlistEditedRef.current = true;
                      setNetlistText(JSON.stringify(EMPTY_NETLIST, null, 2));
                    }}
                  >
                    Start from an example
                  </button>
                )}
                <label className="deck-field">
                  <span>Netlist</span>
                  <textarea
                    rows={12}
                    spellCheck={false}
                    className="deck-code"
                    value={netlistText}
                    onChange={(e) => {
                      netlistEditedRef.current = true;
                      setNetlistText(e.target.value);
                    }}
                  />
                </label>
                <button type="button" className="btn btn--outline" onClick={saveNetlist} disabled={!netlistText.trim() || !!working}>
                  Save the circuit
                </button>
              </details>

              {circuit && (
                <details>
                  <summary>Preview what students get</summary>
                  <RepresentationBrowser
                    data={detail!.result!.json_data!}
                    diagramType="circuit"
                    summary={summary}
                    shortAlt={shortAlt}
                    title={title}
                  />
                </details>
              )}
            </>
          )}

          <div className="deck-card__actions">
            {(d.has_result || d.status === "confirmed") && (
              <label className="create-check">
                <input
                  type="checkbox"
                  checked={d.reviewed}
                  onChange={(e) => void setReviewed(e.target.checked)}
                  disabled={!!working}
                />
                <span>I checked this circuit against the slide</span>
              </label>
            )}
            {(d.has_result || d.status === "confirmed") && (
              <button type="button" className="btn" onClick={confirm} disabled={!!working || reading}>
                {d.status === "confirmed" ? "Update its STEM image" : "Confirm"}
              </button>
            )}
            {confirmed && (
              <Link to={`/editor/${encodeURIComponent(confirmed)}`}>Open it in the circuit editor</Link>
            )}
          </div>

          <p role="status" className="deck-card__said">
            {status}
          </p>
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
