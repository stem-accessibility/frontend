// One box on a slide whose words are written, not read from a drawing: a picture, table, equation or other
// diagram (alt text and a long description), or a flowchart, tree or linked list (the same, plus its shapes
// and links, read from the box). Its crop sits beside a title, alt text and long description, with
// "Write it for me", and Confirm.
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
  type DeckDiagramDetail,
} from "../services/lectureDecks";
import ChartDataTable from "../../charts/components/ChartDataTable";
import { isStructured, kindLabel } from "../services/figureKinds";
import "./lectureDecks.css";

type Props = {
  deckId: string;
  diagram: DeckDiagram;
  /** Its number on the slide, for headings ("box 2"). */
  number: number;
  /** The id of the sentence on the page that says where the pictures go. */
  noteId: string;
  /** A read started from the page (Read all): show it as busy. */
  busy?: boolean;
  onChanged: (d: DeckDiagram) => void;
  /** Ask the page to read this box (so Read all and this button share one queue). Flowcharts only. */
  onRead?: (d: DeckDiagram) => Promise<void>;
};

const problem = (e: unknown) => {
  const raw = e instanceof Error ? e.message : "";
  return raw.replace(/^\d{3}[^:]*:\s*/, "") || "Something went wrong. Please try again.";
};

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export default function DeckDescribedCard({ deckId, diagram, number, noteId, busy, onChanged, onRead }: Props) {
  const id = useId();
  const structured = isStructured(diagram.kind);
  const isChart = diagram.kind === "chart";
  const reads = structured || isChart;
  const [detail, setDetail] = useState<DeckDiagramDetail | null>(null);
  const [title, setTitle] = useState("");
  const [alt, setAlt] = useState("");
  const [long, setLong] = useState("");
  const [saved, setSaved] = useState({ title: "", alt: "", long: "" });
  const [fromDraft, setFromDraft] = useState(false);
  const [reviewed, setReviewed] = useState(diagram.reviewed);
  const [confirmedId, setConfirmedId] = useState<string | null>(diagram.flowchart_id);
  const [crop, setCrop] = useState<string | null>(null);
  const [picture, setPicture] = useState<File | null>(null);
  const [working, setWorking] = useState("");
  const [status, setStatus] = useState("");
  const [problems, setProblems] = useState<string[]>([]);
  const [altError, setAltError] = useState<string | null>(null);
  const altRef = useRef<HTMLTextAreaElement>(null);
  // Words the person typed must survive a reload (a read or Write all finishing elsewhere). A draft that was
  // only filled in for them to check does not count: a better answer replaces it.
  const typedRef = useRef(false);
  const typed = () => {
    typedRef.current = true;
    setFromDraft(false);
  };
  const changed = title !== saved.title || alt !== saved.alt || long !== saved.long;

  const d = detail ?? diagram;
  const graph = detail?.result?.json_data as { nodes?: unknown[]; edges?: unknown[] } | undefined;
  const nodes = Array.isArray(graph?.nodes) ? graph!.nodes!.length : 0;
  const edges = Array.isArray(graph?.edges) ? graph!.edges!.length : 0;
  const table = isChart ? (detail?.result?.json_data as unknown as { dataset?: { columns?: string[]; rows?: Record<string, string | number | null>[] }; config?: { preset?: string | null } } | undefined) : undefined;
  const columns = table?.dataset?.columns ?? [];
  const rows = table?.dataset?.rows ?? [];
  const reading = !!busy || diagram.status === "processing" || working === "read";

  const version = `${diagram.status}|${diagram.has_result}|${diagram.has_crop}|${diagram.attempts}`;
  useEffect(() => {
    let cancelled = false;
    getDiagram(deckId, diagram.diagram_id)
      .then((full) => {
        if (cancelled) return;
        setDetail(full);
        setReviewed(full.reviewed);
        if (typedRef.current) return;
        const r = { title: full.result?.title ?? "", alt: full.result?.short_alt ?? "", long: full.result?.summary ?? "" };
        setSaved(r);
        const draftAlt = (full.draft_short_alt ?? "").trim();
        if (!r.alt.trim() && draftAlt) {
          // Nothing saved yet: start from the draft, so there is something to check, not a blank box.
          setTitle(r.title || full.what || "");
          setAlt(draftAlt);
          setLong(r.long || (full.draft_summary ?? ""));
          setFromDraft(true);
        } else {
          setTitle(r.title);
          setAlt(r.alt);
          setLong(r.long);
          setFromDraft(false);
        }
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

  const read = async () => {
    if (!onRead) return;
    setWorking("read");
    setProblems([]);
    setStatus(isChart ? "Reading the chart. This usually takes under a minute…" : "Reading the shapes and links. This usually takes under a minute…");
    try {
      await onRead(d);
      setStatus(isChart ? "Read. Check the table and the words below." : "Read. Check the shapes and links count and the words below.");
    } catch (e) {
      setStatus("");
      setProblems([`Reading failed: ${problem(e)}`]);
    } finally {
      setWorking("");
    }
  };

  const keep = async () => {
    setWorking("save");
    setProblems([]);
    try {
      const full = await updateDiagram(deckId, diagram.diagram_id, { title, short_alt: alt, summary: long });
      setSaved({ title, alt, long });
      setFromDraft(false);
      typedRef.current = false;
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
  const preset = table?.config?.preset;
  const chartText = reading
    ? "Reading the chart…"
    : diagram.status === "error" && !rows.length
      ? `Reading failed. ${diagram.error ?? ""}`.trim()
      : rows.length
        ? `Read: ${preset ? `a ${preset} chart` : "a chart"} with ${count(rows.length, "row", "rows")} and ${count(columns.length, "column", "columns")}. Check the table and the words, then confirm.`
        : "Read the box to find the chart's data, then check the table and the words and confirm.";
  const readText = reading
    ? "Reading the shapes and links…"
    : diagram.status === "error" && !nodes
      ? `Reading failed. ${diagram.error ?? ""}`.trim()
      : nodes
        ? `Read: ${count(nodes, "shape", "shapes")} and ${count(edges, "link", "links")}. Check the words, then confirm.`
        : "Read the box to find its shapes and links, then check the words and confirm.";
  const statusText = confirmed
    ? "Confirmed: saved as its own STEM image."
    : isChart
      ? chartText
      : structured
        ? readText
      : "Write the alt text and description, check them against the slide, then confirm.";

  return (
    <article className="deck-card" aria-labelledby={`${id}-h`}>
      <h3 id={`${id}-h`}>{heading}</h3>
      <p className="deck-card__status">
        {statusText}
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
          {reads && !confirmed && (
            <div className="deck-card__actions">
              <button
                type="button"
                className={nodes || rows.length ? "btn btn--outline" : "btn"}
                onClick={() => void read()}
                aria-disabled={reading || !!working || diagram.attempts_left <= 0 || undefined}
                aria-describedby={`${id}-tries`}
              >
                {nodes || rows.length || diagram.status === "error" ? "Read again" : "Read this box"}
              </button>
              <span id={`${id}-tries`} className="deck-hint">
                {diagram.attempts_left > 0
                  ? `${count(diagram.attempts_left, "read", "reads")} left for this box.`
                  : "No reads left for this box. Move or redraw the box to start again."}
              </span>
            </div>
          )}
          {isChart && rows.length > 0 && (
            <div>
              {detail?.result?.values_are_estimated && (
                <p className="deck-warning" role="note">
                  The values are estimates read from the picture. Check them against the chart.
                </p>
              )}
              {(detail?.result?.warnings ?? []).length > 0 && (
                <ul className="deck-hint">
                  {detail!.result!.warnings!.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              )}
              <ChartDataTable dataset={{ columns, rows } as never} caption="What was read from the chart" />
            </div>
          )}
          <label className="deck-field">
            <span>Title</span>
            <input
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                typed();
              }}
            />
          </label>
          {fromDraft && (
            <p className="deck-hint" role="note">
              These words were drafted while the model looked at the whole slide. Check them against the box, change
              what is wrong, or use Write it for me to write them again from the box.
            </p>
          )}
          <DescribedFields
            id={id}
            altText={alt}
            onAltText={(v) => {
              setAlt(v);
              typed();
            }}
            longText={long}
            onLongText={(v) => {
              setLong(v);
              typed();
            }}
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
            <button type="button" className="btn" onClick={() => void confirm()} aria-disabled={!!working || reading || undefined}>
              {confirmed ? "Update its STEM image" : "Confirm"}
            </button>
            {confirmedId && (
              <Link to={isChart ? `/charts?row=${encodeURIComponent(confirmedId)}` : `/${structured ? "editor" : "flowchart"}/${encodeURIComponent(confirmedId)}`}>
                {isChart ? "Open it in Visualizations to fix the data" : structured ? "Open it in the editor to fix shapes and links" : "Open it"}
              </Link>
            )}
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
