// One box on a slide whose words are written, not read from a drawing: a picture, table, equation or other
// diagram (alt text and a long description), or a flowchart, tree or linked list (the same, plus its shapes
// and links, read from the box). Its crop sits beside a title, alt text and long description, with
// and "Write it for me". There are no save or confirm buttons: the words save by themselves, and a box becomes
// its own STEM image as soon as it is ready (it has alt text, and for a read box, its data).
import { useCallback, useEffect, useId, useRef, useState , type ReactNode } from "react";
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
import DeckChartDrawn from "./DeckChartDrawn";
import DeckFlowDrawn from "./DeckFlowDrawn";
import DrawingGuard from "./DrawingGuard";
import type { FlowchartData } from "../../../types/types";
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
  /** The control to change the kind of figure, if this was got wrong (shown by the page). */
  kindControl?: ReactNode;
  /** Ask the page to read this box (so Read all and this button share one queue). Flowcharts only. */
  onRead?: (d: DeckDiagram) => Promise<void>;
  /** Lets the page's "Write all" ask this card to fill its empty alt text and long description. */
  registerWriter?: (diagramId: string, writer: ((signal: AbortSignal) => Promise<"wrote" | "nothing">) | null) => void;
};

const problem = (e: unknown) => {
  const raw = e instanceof Error ? e.message : "";
  return raw.replace(/^\d{3}[^:]*:\s*/, "") || "Something went wrong. Please try again.";
};

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export default function DeckDescribedCard({ deckId, diagram, number, noteId, busy, onChanged, onRead, registerWriter, kindControl }: Props) {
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
  const valuesRef = useRef({ title, alt, long });
  valuesRef.current = { title, alt, long };
  const changed = title !== saved.title || alt !== saved.alt || long !== saved.long;

  const d = detail ?? diagram;
  const diagramRef = useRef(diagram);
  diagramRef.current = diagram;
  const graph = detail?.result?.json_data as { nodes?: unknown[]; edges?: unknown[] } | undefined;
  const nodes = Array.isArray(graph?.nodes) ? graph!.nodes!.length : 0;
  const edges = Array.isArray(graph?.edges) ? graph!.edges!.length : 0;
  const table = isChart ? (detail?.result?.json_data as unknown as { dataset?: { columns?: string[]; rows?: Record<string, string | number | null>[] }; config?: { preset?: string | null } } | undefined) : undefined;
  const columns = table?.dataset?.columns ?? [];
  const rows = table?.dataset?.rows ?? [];
  // Something was read, so it can be drawn and compared with the original.
  const drawn = isChart ? rows.length > 0 : structured && nodes > 0;
  const reading = !!busy || diagram.status === "processing" || working === "read";

  const version = `${diagram.status}|${diagram.has_result}|${diagram.has_crop}|${diagram.attempts}`;
  useEffect(() => {
    let cancelled = false;
    getDiagram(deckId, diagram.diagram_id)
      .then((full) => {
        if (cancelled) return;
        setDetail(full);
        if (typedRef.current) return;
        const r = { title: full.result?.title ?? "", alt: full.result?.short_alt ?? "", long: full.result?.summary ?? "" };
        setSaved(r);
        const draftAlt = (full.draft_short_alt ?? "").trim();
        if (!r.alt.trim() && draftAlt) {
          // Nothing saved yet: start from the draft, so there is something to check, not a blank box.
          // The model's few words about the figure are not a title; the title stays the person's.
          setTitle(r.title);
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

  // Words save by themselves, and the box becomes its own STEM image as soon as it is ready. `persist` is the one
  // place that does both. It runs a moment after typing stops, when focus leaves the card, and when the card goes.
  const savingRef = useRef(false);
  const failedKey = useRef("");
  const readyRef = useRef(false);
  const confirmedRef = useRef(diagram.status === "confirmed");
  confirmedRef.current = diagram.status === "confirmed";
  const savedRef = useRef(saved);
  savedRef.current = saved;
  const persist = useCallback(
    async (v?: { title: string; alt: string; long: string }): Promise<boolean> => {
      const cur = v ?? valuesRef.current;
      if (savingRef.current) return false;
      const key = JSON.stringify(cur) + readyRef.current;
      if (key === failedKey.current) return false;
      const s0 = savedRef.current;
      const differs = cur.title !== s0.title || cur.alt !== s0.alt || cur.long !== s0.long;
      if (!differs && (confirmedRef.current || !readyRef.current)) return false;
      savingRef.current = true;
      setWorking("save");
      setProblems([]);
      setStatus("Saving…");
      try {
        let full = diagramRef.current;
        if (differs) {
          full = await updateDiagram(deckId, diagram.diagram_id, { title: cur.title, short_alt: cur.alt, summary: cur.long });
          setSaved(cur);
          typedRef.current = false;
          setFromDraft(false);
          onChanged(full);
        }
        if (readyRef.current) {
          const r = await confirmDiagram(deckId, diagram.diagram_id);
          setConfirmedId(r.flowchart_id);
          onChanged(r.diagram);
          setStatus(r.created ? "Saved. It is now its own STEM image." : "Saved. Its STEM image is up to date.");
        } else {
          setStatus(!cur.alt.trim() ? "Saved. Add alt text to make it a STEM image." : reads ? "Saved. Read the box to finish." : "Saved.");
        }
        return true;
      } catch (e) {
        failedKey.current = key;
        const missing = missingParts(e);
        setStatus("");
        setProblems(missing ? missing.map((m) => `Missing ${MISSING_LABEL[m] ?? m}.`) : [`Not saved: ${problem(e)}. Change a word to try again.`]);
        return false;
      } finally {
        savingRef.current = false;
        setWorking("");
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [deckId, diagram.diagram_id]
  );
  const persistRef = useRef(persist);
  persistRef.current = persist;
  // A picture, table or equation is not made into an image without alt text (the backend would allow it; this
  // page does not). A box that is read into structure (flowchart, tree, list, chart) only needs that structure:
  // its description is built from it. Empty alt text is still saved, so clearing it and typing again works.
  readyRef.current = reads ? (isChart ? rows.length > 0 : nodes > 0) : !!alt.trim();

  // After typing stops (or a draft or a read makes the box ready), save.
  useEffect(() => {
    // Words save even with empty alt text; the box only becomes an image once it has alt text.
    const wantsSave = changed || (readyRef.current && diagram.status !== "confirmed");
    if (!wantsSave) return;
    const t = setTimeout(() => void persistRef.current(), 1200);
    return () => clearTimeout(t);
  }, [title, alt, long, changed, diagram.status, nodes, rows.length, alt.trim() !== ""]);
  // Whatever is still unsaved is saved when the card goes (for example, moving to the next step).
  useEffect(() => () => void persistRef.current(), []);

  // "Write all": fill only what is empty (alt text, long description), never what is there.
  const writeMissing = useCallback(
    async (signal: AbortSignal): Promise<"wrote" | "nothing"> => {
      const v = valuesRef.current;
      if (v.alt.trim() && v.long.trim()) return "nothing";
      const w = await describeBox(deckId, diagram.diagram_id, { signal });
      const next = { title: v.title, alt: v.alt.trim() ? v.alt : w.short_alt, long: v.long.trim() ? v.long : w.summary };
      setAlt(next.alt);
      setLong(next.long);
      valuesRef.current = next;
      await persistRef.current(next);
      return "wrote";
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [deckId, diagram.diagram_id]
  );
  useEffect(() => {
    registerWriter?.(diagram.diagram_id, writeMissing);
    return () => registerWriter?.(diagram.diagram_id, null);
  }, [registerWriter, diagram.diagram_id, writeMissing]);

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

  const confirmed = diagram.status === "confirmed";
  const heading = `Slide ${diagram.page}, box ${number}: ${kindLabel(diagram.kind)}${diagram.what ? `, ${diagram.what}` : ""}`;
  const preset = table?.config?.preset;
  const chartText = reading
    ? "Reading the chart…"
    : diagram.status === "error" && !rows.length
      ? `Reading failed. ${diagram.error ?? ""}`.trim()
      : rows.length
        ? `Read: ${preset ? `a ${preset} chart` : "a chart"} with ${count(rows.length, "row", "rows")} and ${count(columns.length, "column", "columns")}. Check the table and the words.`
        : "Read the box to find the chart's data, then check the table and the words.";
  const readText = reading
    ? "Reading the shapes and links…"
    : diagram.status === "error" && !nodes
      ? `Reading failed. ${diagram.error ?? ""}`.trim()
      : nodes
        ? `Read: ${count(nodes, "shape", "shapes")} and ${count(edges, "link", "links")}. Check the words.`
        : "Read the box to find its shapes and links, then check the words.";
  const statusText = confirmed
    ? "Saved as its own STEM image."
    : isChart
      ? chartText
      : structured
        ? readText
      : alt.trim()
        ? "Check the words against the slide."
        : "Not a STEM image yet: it needs alt text.";

  return (
    <article className="deck-card" aria-labelledby={`box-${diagram.diagram_id}`}>
      <h3 id={`box-${diagram.diagram_id}`} tabIndex={-1}>{heading}</h3>
      <p className="deck-card__status">
        {statusText}
      </p>
      {kindControl}
      {diagram.stale && (
        <p className="deck-warning" role="note">
          The slide changed after this box was set up. Check it against the new slide.
        </p>
      )}
      {/* Once something has been read, the original and what was read are side by side and large. */}
      {drawn && (
        <div className="deck-card__compare">
          {crop ? (
            <figure className="deck-card__crop">
              <figcaption>From the slide</figcaption>
              <img src={crop} alt={`The box on slide ${diagram.page}, as cut from the slide.`} />
            </figure>
          ) : (
            <p className="deck-hint">Getting the picture…</p>
          )}
          <figure className="deck-card__drawn">
            <figcaption>Drawn from what was read</figcaption>
            <DrawingGuard>
              {isChart ? <DeckChartDrawn data={detail?.result?.json_data} /> : <DeckFlowDrawn data={graph as unknown as FlowchartData} />}
            </DrawingGuard>
          </figure>
        </div>
      )}
      <div className={drawn ? "deck-card__body deck-card__body--fields" : "deck-card__body"}>
        {drawn ? null : crop ? (
          <figure className="deck-card__crop">
            <img src={crop} alt={`The box on slide ${diagram.page}, as cut from the slide.`} />
            <figcaption>From the slide</figcaption>
          </figure>
        ) : (
          <p className="deck-hint">Getting the picture…</p>
        )}
        <div
          className="deck-card__fields"
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) void persistRef.current();
          }}
        >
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
                {diagram.attempts_left <= 0
                  ? "No reads left for this box. Move or redraw the box to start again."
                  : diagram.attempts_left === 1
                    ? "1 read left for this box."
                    : ""}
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
                <details className="deck-more">
                  <summary>Notes from reading the chart ({detail!.result!.warnings!.length})</summary>
                  <ul>
                    {detail!.result!.warnings!.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </details>
              )}
              <ChartDataTable dataset={{ columns, rows } as never} caption="What was read from the chart" />
            </div>
          )}
          <label className="deck-field">
            <span>Title</span>
            <input
              value={title}
              placeholder={diagram.what ?? undefined}
              onChange={(e) => {
                setTitle(e.target.value);
                typed();
              }}
            />
          </label>
          {fromDraft && (
            <p className="deck-hint" role="note">
              Drafted from the whole slide. Check it.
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
            nextStep="change anything that is wrong. It saves by itself"
            sourcePage="DeckDescribedCard"
            saveStatus={status}
          />
          <div className="deck-card__actions">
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
