import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import SharingControl from "../../../components/SharingControl";
import DeckBoxEditor, { type EditBox } from "../components/DeckBoxEditor";
import DeckReviewCard from "../components/DeckReviewCard";
import DeckSlidesChanged from "../components/DeckSlidesChanged";
import { circuitProblems, isStopped } from "../../circuits/circuits";
import {
  createLimiter,
  deleteDeck,
  findCircuits,
  getDeck,
  readBox,
  runLimited,
  saveBoxes,
  shareDeck,
  slideImage,
  updateDeck,
  type DeckDiagram,
  type DeckStage,
  type LectureDeckDetail,
} from "../services/lectureDecks";
import type { Sharing } from "../../../lib/sharing";
import KindControl from "../components/KindControl";
import { isDescribed, isReadable, isReadIntoData, isStructured, kindLabel } from "../services/figureKinds";
import DeckDescribedCard from "../components/DeckDescribedCard";
import "../components/lectureDecks.css";
import "../../../components/access-reps/styles/AccessibleTable.css";

/** How many slides or boxes are worked on at once. */
const AT_ONCE = 3;

const STEPS: { stage: DeckStage; label: string }[] = [
  { stage: "finding", label: "1. Find the figures" },
  { stage: "boxes", label: "2. Check the boxes" },
  { stage: "review", label: "3. Review" },
  { stage: "overview", label: "4. Share" },
];

const SLIDE_STATUS: Record<string, string> = {
  new: "Not looked at yet",
  finding: "Looking for figures…",
  found: "Looked at",
  confirmed: "Boxes checked",
  error: "Couldn't look",
};

const toEditBoxes = (diagrams: DeckDiagram[], page: number): EditBox[] =>
  diagrams
    .filter((d) => d.page === page)
    .map((d) => ({
      key: d.diagram_id,
      diagram_id: d.diagram_id,
      box: d.box,
      origin: d.origin,
      kind: d.kind,
      skipped: d.skipped,
      what: d.what,
    }));

/** The TA's workspace for one lecture deck. */
export default function LectureDeckPage() {
  const id = useId();
  const navigate = useNavigate();
  const { deckId = "" } = useParams<{ deckId: string }>();
  const [deck, setDeck] = useState<LectureDeckDetail | null>(null);
  const [loadError, setLoadError] = useState("");
  const [stage, setStage] = useState<DeckStage>("finding");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const headingRef = useRef<HTMLHeadingElement | null>(null);

  // Leaving the page stops finding and reading: no new jobs start, and waiting for running ones
  // stops (each box's read is limited, so none is spent for a page nobody is looking at).
  const leftRef = useRef<AbortController>(new AbortController());
  useEffect(() => {
    const left = new AbortController();
    leftRef.current = left;
    return () => left.abort();
  }, []);

  const reload = useCallback(async () => {
    const d = await getDeck(deckId);
    setDeck(d);
    return d;
  }, [deckId]);

  useEffect(() => {
    let cancelled = false;
    getDeck(deckId)
      .then((d) => {
        if (cancelled) return;
        setDeck(d);
        setStage(d.stage);
      })
      .catch((e) => !cancelled && setLoadError(circuitProblems(e).join(" ")));
    return () => {
      cancelled = true;
    };
  }, [deckId]);

  const goTo = async (next: DeckStage) => {
    // Unsaved boxes are saved before leaving step 2, as switching slides does; if that fails, stay.
    if (stage === "boxes" && next !== "boxes" && boxesDirtyRef.current && !(await storeBoxes(false))) return;
    setStage(next);
    setStatus("");
    setError("");
    void updateDeck(deckId, { stage: next }).catch(() => undefined);
    headingRef.current?.focus();
  };

  // --- step 1: find the figures ---------------------------------------------------------------
  const [finding, setFinding] = useState<Set<number>>(new Set());
  const find = async (pages: number[]) => {
    setError("");
    setFinding(new Set(pages));
    let done = 0;
    let found = 0;
    let setAside = 0;
    const failed: number[] = [];
    setStatus(`Looking for figures on ${pages.length} ${pages.length === 1 ? "slide" : "slides"}…`);
    const signal = leftRef.current.signal;
    await runLimited(pages, AT_ONCE, async (page) => {
      try {
        const r = await findCircuits(deckId, page, { signal });
        found += r.found;
        setAside += r.skipped ?? 0;
      } catch (e) {
        if (!isStopped(e)) failed.push(page);
      } finally {
        done += 1;
        setFinding((s) => {
          const next = new Set(s);
          next.delete(page);
          return next;
        });
        setStatus(`Looked at ${done} of ${pages.length} slides.`);
      }
    }, signal);
    if (signal.aborted) return;
    await reload().catch(() => undefined);
    setStatus(
      `Done. Found ${found} ${found === 1 ? "figure" : "figures"}.` +
        (setAside ? ` ${setAside} decorative ${setAside === 1 ? "image was" : "images were"} set aside.` : "") +
        (failed.length ? ` Couldn't look at ${failed.length === 1 ? "slide" : "slides"} ${failed.sort((a, b) => a - b).join(", ")}; draw those boxes by hand.` : "")
    );
  };

  // --- step 2: boxes -----------------------------------------------------------------------------
  const [page, setPage] = useState(1);
  // Review goes one slide at a time.
  const [reviewPage, setReviewPage] = useState(1);
  const goReview = (n: number) => {
    setReviewPage(n);
    setTimeout(() => document.getElementById(`${id}-review-slide`)?.focus(), 0);
  };
  const [boxes, setBoxes] = useState<EditBox[]>([]);
  const [boxesDirty, setBoxesDirtyState] = useState(false);
  const boxesDirtyRef = useRef(false);
  const setBoxesDirty = (dirty: boolean) => {
    boxesDirtyRef.current = dirty;
    setBoxesDirtyState(dirty);
  };
  const [slideUrl, setSlideUrl] = useState<string | null>(null);
  const [savingBoxes, setSavingBoxes] = useState(false);
  // The slide whose boxes are being edited, and the saved boxes it started from.
  const seededRef = useRef<{ page: number; ids: Set<string> } | null>(null);

  useEffect(() => {
    if (!deck || stage !== "boxes") {
      seededRef.current = null;
      return;
    }
    const saved = toEditBoxes(deck.diagrams, page);
    const seeded = seededRef.current;
    if (seeded?.page === page && boxesDirtyRef.current) {
      // The deck was reloaded (finding figures finished, a read came back) while the TA has
      // unsaved boxes on this slide: keep theirs, and add only boxes that are new since.
      const added = saved.filter((b) => b.diagram_id && !seeded.ids.has(b.diagram_id));
      if (added.length) {
        setBoxes((mine) => [...mine, ...added]);
        setStatus(`${added.length} new ${added.length === 1 ? "box was" : "boxes were"} found on this slide and added to yours.`);
      }
      seeded.ids = new Set([...seeded.ids, ...added.map((b) => b.diagram_id!)]);
      return;
    }
    // A new slide, or a reload with nothing unsaved: start from what is saved.
    seededRef.current = { page, ids: new Set(saved.map((b) => b.diagram_id!).filter(Boolean)) };
    setBoxes(saved);
    setBoxesDirty(false);
  }, [deck, page, stage]);

  useEffect(() => {
    if (stage !== "boxes" || !deck) return;
    let cancelled = false;
    setSlideUrl(null);
    slideImage(deckId, page)
      .then((url) => !cancelled && setSlideUrl(url))
      .catch(() => !cancelled && setError(`Couldn't load slide ${page}.`));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deckId, page, stage, !!deck]);

  const storeBoxes = async (confirm: boolean) => {
    setSavingBoxes(true);
    setError("");
    try {
      const r = await saveBoxes(
        deckId,
        page,
        boxes.map((b) => ({
          ...(b.diagram_id ? { diagram_id: b.diagram_id } : {}),
          box: b.box,
          kind: b.kind,
          skipped: b.skipped,
        })),
        confirm
      );
      setBoxesDirty(false);
      setStatus(
        `Saved ${r.diagrams.length} ${r.diagrams.length === 1 ? "box" : "boxes"} on slide ${page}${confirm ? " and marked it checked" : ""}.`
      );
      await reload();
      return true;
    } catch (e) {
      setError(circuitProblems(e).join(" "));
      return false;
    } finally {
      setSavingBoxes(false);
    }
  };

  const switchSlide = async (next: number) => {
    if (boxesDirty && !(await storeBoxes(false))) return;
    setPage(next);
    setStatus("");
  };

  // --- step 3: review ----------------------------------------------------------------------------
  // "Read all" and each card's Read button share one queue: at most AT_ONCE reads at a time, and
  // a box that is waiting or being read is never read again (each box has only two reads).
  const [reading, setReading] = useState<Set<string>>(new Set());
  const readQueue = useRef(createLimiter(AT_ONCE));
  const readsInFlight = useRef(new Map<string, Promise<void>>());
  const readOne = useCallback(
    (d: DeckDiagram): Promise<void> => {
      const already = readsInFlight.current.get(d.diagram_id);
      if (already) return already;
      const signal = leftRef.current.signal;
      setReading((s) => new Set(s).add(d.diagram_id));
      const run = readQueue.current(async () => {
        if (signal.aborted) return;
        await readBox(deckId, d.diagram_id, { signal });
      }).finally(async () => {
        readsInFlight.current.delete(d.diagram_id);
        setReading((s) => {
          const next = new Set(s);
          next.delete(d.diagram_id);
          return next;
        });
        if (!signal.aborted) await reload().catch(() => undefined);
      });
      readsInFlight.current.set(d.diagram_id, run);
      return run;
    },
    [deckId, reload]
  );

  const readAll = async () => {
    if (!deck) return;
    const todo = deck.diagrams.filter(
      (d) => !d.skipped && (isReadable(d.kind) || isReadIntoData(d.kind)) && d.status === "draft" && d.attempts_left > 0 && !readsInFlight.current.has(d.diagram_id)
    );
    setError("");
    setStatus(`Reading ${todo.length} ${todo.length === 1 ? "box" : "boxes"}, ${AT_ONCE} at a time…`);
    let failed = 0;
    await Promise.all(
      todo.map((d) =>
        readOne(d).catch((e) => {
          if (!isStopped(e)) failed += 1;
        })
      )
    );
    if (leftRef.current.signal.aborted) return;
    setStatus(`Done reading.${failed ? ` ${failed} ${failed === 1 ? "box" : "boxes"} couldn't be read; see below.` : ""}`);
  };

  // A box that was given the wrong kind can be changed while reviewing. The backend starts the box over (what was
  // read and the words are cleared), as when it is retyped in step 2.
  const [kindMsg, setKindMsg] = useState("");
  const changeKind = async (d: DeckDiagram, kind: string) => {
    if (!deck || kind === d.kind) return;
    setKindMsg("");
    try {
      const same = deck.diagrams.filter((x) => x.page === d.page);
      const r = await saveBoxes(
        deckId,
        d.page,
        same.map((x) => ({ diagram_id: x.diagram_id, box: x.box, kind: x.diagram_id === d.diagram_id ? kind : x.kind, skipped: x.skipped }))
      );
      setDeck((cur) => (cur ? { ...cur, diagrams: [...cur.diagrams.filter((x) => x.page !== d.page), ...r.diagrams] } : cur));
      setKindMsg(`Slide ${d.page}: changed to ${kindLabel(kind)}. It starts over: read it again if it is a figure, and check the words.`);
    } catch (e) {
      setKindMsg(`The kind was not changed: ${circuitProblems(e).join(" ")}`);
    }
  };
  const kindControl = (d: DeckDiagram) => (
    <KindControl
      key={`${d.diagram_id}-${d.kind}`}
      kind={d.kind}
      hasWork={d.has_result || d.status === "confirmed" || !!(d.short_alt ?? "").trim()}
      onChange={(k) => void changeKind(d, k)}
    />
  );

  const onDiagramChanged = (changed: DeckDiagram) =>
    setDeck((d) =>
      d
        ? {
            ...d,
            diagrams: d.diagrams.map((x) => (x.diagram_id === changed.diagram_id ? { ...x, ...changed } : x)),
          }
        : d
    );

  // Write all: for every box on a slide that is described or read, write the alt text and long description
  // that are still empty. It never changes words that are there. Each card does its own writing (it knows
  // what is typed in it), so the page only asks them.
  const writers = useRef(new Map<string, (signal: AbortSignal) => Promise<"wrote" | "nothing">>());
  const registerWriter = useCallback(
    (diagramId: string, writer: ((signal: AbortSignal) => Promise<"wrote" | "nothing">) | null) => {
      if (writer) writers.current.set(diagramId, writer);
      else writers.current.delete(diagramId);
    },
    []
  );
  const [writing, setWriting] = useState<number | null>(null);
  const [writeMsg, setWriteMsg] = useState<{ page: number; text: string } | null>(null);
  const writeAll = async (p: number, list: DeckDiagram[]) => {
    const todo = list.filter((d) => !d.skipped && (isDescribed(d.kind) || isReadIntoData(d.kind)) && d.status !== "confirmed");
    if (todo.length === 0 || writing !== null) return;
    setWriting(p);
    setWriteMsg({ page: p, text: `Writing on slide ${p}. This usually takes a few seconds for each box.` });
    const signal = leftRef.current.signal;
    let wrote = 0;
    let failed = 0;
    await runLimited(todo, AT_ONCE, async (d) => {
      const write = writers.current.get(d.diagram_id);
      if (!write) return;
      try {
        if ((await write(signal)) === "wrote") wrote += 1;
      } catch (e) {
        if (!isStopped(e)) failed += 1;
      }
    }, signal);
    setWriting(null);
    if (signal.aborted) return;
    setWriteMsg({
      page: p,
      text:
        (wrote
          ? `Wrote the missing words for ${wrote} ${wrote === 1 ? "box" : "boxes"} on slide ${p}. Words that were already there were not changed. Check each against the slide.`
          : failed
            ? ""
            : `Nothing to write on slide ${p}: every box already has alt text and a long description.`) +
        (failed ? ` ${failed} ${failed === 1 ? "box" : "boxes"} couldn't be written; try Write it for me on ${failed === 1 ? "it" : "each"}, or write the words yourself.` : ""),
    });
  };

  // --- step 4: share -----------------------------------------------------------------------------
  const [newTitle, setNewTitle] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  // The confirm buttons replace "Delete this deck…" (and back), so move focus with them rather than
  // letting it drop to the page.
  const deleteToggleRef = useRef<HTMLButtonElement | null>(null);
  const keepRef = useRef<HTMLButtonElement | null>(null);
  const deletingShownRef = useRef(false);
  useEffect(() => {
    if (deleting) keepRef.current?.focus();
    else if (deletingShownRef.current) deleteToggleRef.current?.focus();
    deletingShownRef.current = deleting;
  }, [deleting]);

  const saveSharing = async (next: { sharing: Sharing; imagePublic: boolean }) => {
    const updated = await shareDeck(deckId, next.sharing, next.imagePublic);
    setDeck((d) => (d ? { ...d, ...updated } : d));
  };

  const rename = async () => {
    if (newTitle === null || !newTitle.trim()) return;
    try {
      const updated = await updateDeck(deckId, { title: newTitle.trim() });
      setDeck((d) => (d ? { ...d, ...updated } : d));
      setNewTitle(null);
      setStatus("Renamed.");
    } catch (e) {
      setError(circuitProblems(e).join(" "));
    }
  };

  const remove = async () => {
    try {
      const r = await deleteDeck(deckId);
      navigate("/lecture-decks", {
        state: { message: `Deleted. ${r.diagrams_kept_private} confirmed figures stay in your figures, now private.` },
      });
    } catch (e) {
      setError(circuitProblems(e).join(" "));
    }
  };

  const bySlide = useMemo(() => {
    const m = new Map<number, DeckDiagram[]>();
    for (const d of deck?.diagrams ?? []) m.set(d.page, [...(m.get(d.page) ?? []), d]);
    return m;
  }, [deck]);

  if (loadError) {
    return (
      <div className="deck-page">
        <h1>Lecture deck</h1>
        <p role="alert">{loadError}</p>
        <p>
          <Link to="/lecture-decks">Back to your lecture decks</Link>
        </p>
      </div>
    );
  }
  if (!deck) {
    return (
      <div className="deck-page">
        <p role="status">Loading the deck…</p>
      </div>
    );
  }

  const slide = deck.slides.find((s) => s.page === page) ?? deck.slides[0];
  const unread = deck.diagrams.filter((d) => !d.skipped && (isReadable(d.kind) || isReadIntoData(d.kind)) && d.status === "draft" && d.attempts_left > 0).length;
  const confirmed = deck.diagrams.filter((d) => d.status === "confirmed");
  // Boxes that became images with the model's drafted alt text, never changed by a person.
  const unchecked = confirmed.filter((d) => {
    const draft = (d.draft_short_alt ?? "").trim();
    return !!draft && (d.short_alt ?? "").trim() === draft;
  });
  // Only a picture, table or equation needs alt text written; a read diagram or circuit is described from its structure.
  const noAlt = confirmed.filter((d) => isDescribed(d.kind) && !(d.short_alt ?? "").trim());
  // Boxes that students will not see, because they are not images yet.
  const pending = deck.diagrams.filter((d) => !d.skipped && d.status !== "confirmed");
  // Review jumps between the slides that still have something to do, so slides with no figures, or with every
  // figure already accessible, are not stepped through one by one. (The Slide menu still reaches any slide.)
  const pendingPages = [...new Set(pending.map((d) => d.page))].sort((a, b) => a - b);
  const nextPending = pendingPages.find((p) => p > reviewPage);
  const prevPending = [...pendingPages].reverse().find((p) => p < reviewPage);
  const checkFirst = async (which: DeckDiagram | undefined = unchecked[0] ?? noAlt[0]) => {
    const first = which;
    if (!first) return;
    // Review shows one slide at a time: go to the box's slide first.
    setReviewPage(first.page);
    await goTo("review");
    setTimeout(() => {
      const h = document.getElementById(`box-${first.diagram_id}`);
      h?.scrollIntoView?.({ block: "center" });
      h?.focus();
    }, 50);
  };
  const publicPath = deck.public_slug ? `/d/${deck.public_slug}` : null;

  return (
    <section className="deck-page" aria-labelledby={`${id}-h`}>
      <div>
        <p>
          <Link to="/lecture-decks">Lecture decks</Link>
        </p>
        <h1 id={`${id}-h`}>{deck.title || "Untitled deck"}</h1>
        <p className="deck-hint">
          {deck.counts.slides} slides, {deck.counts.diagrams} boxes, {deck.counts.read} read,{" "}
          {deck.counts.confirmed} confirmed.
        </p>
      </div>

      <nav className="deck-steps" aria-label="Steps">
        <ol>
          {STEPS.map((s) => (
            <li key={s.stage}>
              <button
                type="button"
                className={stage === s.stage ? "btn" : "btn btn--outline"}
                aria-current={stage === s.stage ? "step" : undefined}
                onClick={() => void goTo(s.stage)}
              >
                {s.label}
              </button>
            </li>
          ))}
        </ol>
      </nav>

      {/* The step buttons above already name the step, so the heading is only for screen readers and for focus. */}
      <h2 ref={headingRef} tabIndex={-1} className="sr-only">
        {STEPS.find((s) => s.stage === stage)?.label.replace(/^\d\. /, "")}
      </h2>
      <p role="status" className="deck-live">
        {status}
      </p>
      {error && (
        <p role="alert" className="deck-warning">
          {error}
        </p>
      )}

      {stage === "finding" && (
        <section className="deck-panel" aria-label="Find the figures">
          <div className="deck-choices">
            <div className="deck-choice" role="group" aria-label="Find figures with AI">
              <p className="deck-hint">The AI model puts a box around each figure on each slide. You check them in the next step.</p>
              <button
                type="button"
                className="btn"
                disabled={finding.size > 0 || !deck.slides.some((s) => s.status === "new" || s.status === "error")}
                onClick={() => find(deck.slides.filter((s) => s.status === "new" || s.status === "error").map((s) => s.page))}
              >
                Find figures with AI
              </button>
            </div>
            <div className="deck-choice" role="group" aria-label="Find figures manually">
              <p className="deck-hint">Draw the boxes yourself on each slide in the next step.</p>
              <button type="button" className="btn btn--outline" onClick={() => void goTo("boxes")}>
                Find figures manually
              </button>
            </div>
          </div>
          <table className="styled-table">
            <caption>Slides</caption>
            <thead>
              <tr>
                <th scope="col">Slide</th>
                <th scope="col">Status</th>
                <th scope="col">Boxes</th>
                <th scope="col">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {deck.slides.map((s) => (
                <tr key={s.page}>
                  <th scope="row">Slide {s.page}</th>
                  <td>
                    {finding.has(s.page) ? SLIDE_STATUS.finding : SLIDE_STATUS[s.status] ?? s.status}
                    {s.status === "error" && s.detect_error ? `: ${s.detect_error}` : ""}
                  </td>
                  <td>{(bySlide.get(s.page) ?? []).filter((d) => !d.skipped).length}</td>
                  <td>
                    <button
                      type="button"
                      className="btn btn--outline"
                      disabled={finding.size > 0}
                      onClick={() => find([s.page])}
                      aria-label={`Look again at slide ${s.page}`}
                    >
                      Look again
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div>
            <button type="button" className="btn" onClick={() => void goTo("boxes")}>
              Next: check the boxes
            </button>
          </div>
        </section>
      )}

      {stage === "boxes" && slide && (
        <section className="deck-panel" aria-label="Check the boxes">
          <div className="deck-panel__row">
            <label className="deck-field deck-field--inline">
              <span>Slide</span>
              <select value={page} disabled={savingBoxes} onChange={(e) => void switchSlide(Number(e.target.value))}>
                {deck.slides.map((s) => (
                  <option key={s.page} value={s.page}>
                    Slide {s.page}: {(bySlide.get(s.page) ?? []).filter((d) => !d.skipped).length} boxes
                    {s.status === "confirmed" ? ", checked" : ""}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="btn btn--outline"
              disabled={page <= 1 || savingBoxes}
              onClick={() => void switchSlide(page - 1)}
            >
              Previous slide
            </button>
            {page < deck.slides.length && (
              <button type="button" className="btn btn--outline" disabled={savingBoxes} onClick={() => void switchSlide(page + 1)}>
                Next slide
              </button>
            )}
          </div>
          {slide.status === "error" && slide.detect_error && <p className="deck-warning">{slide.detect_error}</p>}
          <DeckBoxEditor
            page={slide.page}
            imageUrl={slideUrl}
            boxes={boxes}
            disabled={savingBoxes}
            onChange={(next) => {
              setBoxes(next);
              setBoxesDirty(true);
            }}
          />
          <div className="deck-panel__row">
            <button type="button" className="btn btn--outline" disabled={savingBoxes || !boxesDirty} onClick={() => void storeBoxes(false)}>
              Save boxes
            </button>
            <button type="button" className="btn" disabled={savingBoxes} onClick={() => void storeBoxes(true)}>
              Save and mark slide {slide.page} checked
            </button>
            {boxesDirty && <span className="status-chip status-chip--warn">Unsaved boxes</span>}
          </div>
          <p className="deck-hint">Moving a box that was already read means it is read again.</p>
          <div>
            <button
              type="button"
              className="btn"
              onClick={() => void goTo("review")}
            >
              Next: review and confirm
            </button>
          </div>
        </section>
      )}

      {stage === "review" && (
        <section className="deck-panel" aria-label="Review">
          <p className="deck-hint">
            Check the words for each figure against the slide. They save by themselves.
          </p>
          <div className="deck-panel__row">
            <button type="button" className="btn" onClick={readAll} disabled={unread === 0 || reading.size > 0}>
              Read the {unread} {unread === 1 ? "box" : "boxes"} not read yet
            </button>
          </div>
          {deck.diagrams.length === 0 && <p>No boxes yet. Go back to step 2 and draw them.</p>}
          {deck.diagrams.some((d) => !d.skipped && (isDescribed(d.kind) || isReadIntoData(d.kind))) && (
            <>
              <p id={`${id}-ai-note`} className="deck-hint">
                Write it for me and Write all send the image in a box to an AI model. Do not use slides with personal
                or confidential information.
              </p>
              <details className="deck-more">
                <summary>Where the images go</summary>
                <p>
                  The image goes through OpenRouter, which is set to use only providers that keep no data (zero data
                  retention).
                  {deck.diagrams.some((d) => !d.skipped && isStructured(d.kind)) &&
                    " Reading a flowchart, tree or linked list also sends its image to Google Cloud Vision to read its text. Google Cloud Vision is separate and is not covered by that setting."}{" "}
                  These providers are not FERPA approved.
                </p>
              </details>
            </>
          )}
          <div className="deck-panel__row">
            <label className="deck-field deck-field--inline">
              <span>Slide</span>
              <select value={reviewPage} onChange={(e) => goReview(Number(e.target.value))}>
                {deck.slides.map((s) => {
                  const n = (bySlide.get(s.page) ?? []).filter((d) => !d.skipped).length;
                  return (
                    <option key={s.page} value={s.page}>
                      Slide {s.page}: {n} {n === 1 ? "box" : "boxes"}
                    </option>
                  );
                })}
              </select>
            </label>
            {prevPending !== undefined && (
              <button type="button" className="btn btn--outline" onClick={() => goReview(prevPending)}>
                Previous slide that is not accessible yet
              </button>
            )}
            {nextPending !== undefined && (
              <button type="button" className="btn btn--outline" onClick={() => goReview(nextPending)}>
                Next slide that is not accessible yet
              </button>
            )}
          </div>
          {kindMsg && (
            <p role="status" className="deck-hint">
              {kindMsg}
            </p>
          )}
          {(bySlide.get(reviewPage) ?? []).filter((d) => !d.skipped).length === 0 && (
            <p className="deck-hint">No boxes on slide {reviewPage}.</p>
          )}
          {[[reviewPage, bySlide.get(reviewPage) ?? []] as [number, DeckDiagram[]]]
            .map(([p, list]) => (
              <div key={p} className="deck-review-slide">
                <h3 id={`${id}-review-slide`} tabIndex={-1}>
                  Slide {p}
                </h3>
                {list.some((d) => !d.skipped && (isDescribed(d.kind) || isReadIntoData(d.kind)) && d.status !== "confirmed") && (
                  <div className="deck-panel__row">
                    <button
                      type="button"
                      className="btn btn--outline"
                      onClick={() => void writeAll(p, list)}
                      aria-disabled={writing !== null || undefined}
                      aria-describedby={`${id}-ai-note`}
                    >
                      Write all on slide {p}
                    </button>
                    <span className="deck-hint">Fills empty alt text and long descriptions only.</span>
                    {writeMsg?.page === p && (
                      <p role="status" className="deck-hint">
                        {writeMsg.text}
                      </p>
                    )}
                  </div>
                )}
                {list.map((d, i) =>
                  d.skipped ? null : isDescribed(d.kind) || isReadIntoData(d.kind) ? (
                    <DeckDescribedCard
                      key={d.diagram_id}
                      deckId={deckId}
                      diagram={d}
                      number={i + 1}
                      noteId={`${id}-ai-note`}
                      busy={reading.has(d.diagram_id)}
                      onChanged={onDiagramChanged}
                      onRead={isReadIntoData(d.kind) ? readOne : undefined}
                      registerWriter={registerWriter}
                      kindControl={kindControl(d)}
                    />
                  ) : isReadable(d.kind) ? (
                    <DeckReviewCard
                      key={d.diagram_id}
                      deckId={deckId}
                      diagram={d}
                      number={i + 1}
                      busy={reading.has(d.diagram_id)}
                      onChanged={onDiagramChanged}
                      onRead={readOne}
                      kindControl={kindControl(d)}
                    />
                  ) : (
                    <p key={d.diagram_id} className="deck-hint">
                      Slide {p}, box {i + 1}: {kindLabel(d.kind)}
                      {d.what ? ` (${d.what})` : ""}. Reading this kind of figure is not available yet. Change its kind in
                      step 2 if it is a logic circuit, or leave it.
                    </p>
                  )
                )}
              </div>
            ))}
          <div className="deck-panel__row">
            {nextPending !== undefined && (
              <button type="button" className="btn" onClick={() => goReview(nextPending)}>
                Next slide that is not accessible yet
              </button>
            )}
            <button type="button" className={nextPending !== undefined ? "btn btn--outline" : "btn"} onClick={() => void goTo("overview")}>
              Next: share
            </button>
          </div>
        </section>
      )}

      {stage === "overview" && (
        <>
          <section className="deck-panel" aria-labelledby={`${id}-share`}>
            <h3 id={`${id}-share`}>Share with your students</h3>
            <p className="deck-hint">
              Students get one page with each figure, its alt text and a link to every accessible version. They
              don&apos;t need an account.
            </p>
            <SharingControl
              sharing={deck.sharing}
              imagePublic={deck.image_public}
              hasImage
              publicPath={publicPath}
              onSave={saveSharing}
              openLabel="Open the accessible page"
            />
            {confirmed.length === 0 && (
              <p className="deck-warning">No figures are ready yet, so the accessible page would be empty.</p>
            )}
            {pending.length > 0 && (
              <p className="deck-warning" role="note">
                {pending.length} {pending.length === 1 ? "box is" : "boxes are"} not accessible yet, so students will not
                see {pending.length === 1 ? "it" : "them"} (on {pending.length === 1 ? "slide" : "slides"}{" "}
                {[...new Set(pending.map((d) => d.page))].sort((x, y) => x - y).join(", ")}). Each card says what it still
                needs.{" "}
                <button type="button" className="btn btn--outline" onClick={() => void checkFirst(pending[0])}>
                  Go to the first box that is not accessible yet
                </button>
              </p>
            )}
            {noAlt.length > 0 && (
              <p className="deck-warning" role="note">
                {noAlt.length} of {confirmed.length} {confirmed.length === 1 ? "figure has" : "figures have"} no alt text now, so
                students who use a screen reader will not know what {noAlt.length === 1 ? "it shows" : "they show"}.{" "}
                <button type="button" className="btn btn--outline" onClick={() => void checkFirst()}>
                  Go to the first one
                </button>
              </p>
            )}
            {unchecked.length > 0 && (
              <p className="deck-warning" role="note">
                {unchecked.length} of {confirmed.length} {confirmed.length === 1 ? "figure still uses" : "figures still use"} the
                model&apos;s drafted alt text. Check {unchecked.length === 1 ? "it" : "them"} against the slide.{" "}
                <button type="button" className="btn btn--outline" onClick={() => void checkFirst()}>
                  Go to the first one
                </button>
              </p>
            )}
            {confirmed.length > 0 && (
              <>
                <h4>Confirmed figures</h4>
                <ul>
                  {confirmed.map((d) => (
                    <li key={d.diagram_id}>
                      Slide {d.page}: {d.title || "Untitled circuit"}{" "}
                      {d.flowchart_id && (
                        <Link to={`/editor/${encodeURIComponent(d.flowchart_id)}`}>
                          Edit <span className="sr-only">{d.title || `the circuit on slide ${d.page}`}</span>
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>

          <DeckSlidesChanged
            deck={deck}
            onApplied={(updated, findOn) => {
              setDeck(updated);
              if (findOn.length) {
                setStage("finding");
                void find(findOn);
              }
            }}
          />

          <section className="deck-panel" aria-labelledby={`${id}-manage`}>
            <h3 id={`${id}-manage`}>Rename or delete</h3>
            <div className="deck-panel__row">
              <label className="deck-field deck-field--inline">
                <span>Title</span>
                <input value={newTitle ?? deck.title} onChange={(e) => setNewTitle(e.target.value)} />
              </label>
              <button type="button" className="btn btn--outline" onClick={rename} disabled={newTitle === null || !newTitle.trim()}>
                Rename
              </button>
            </div>
            {!deleting ? (
              <div>
                <button
                  ref={deleteToggleRef}
                  type="button"
                  className="btn btn--outline"
                  onClick={() => setDeleting(true)}
                >
                  Delete this deck…
                </button>
              </div>
            ) : (
              <div className="deck-warning" role="group" aria-label="Delete this deck">
                <p>
                  Delete the deck, its slides and its boxes? The accessible page stops working. The{" "}
                  {confirmed.length} confirmed {confirmed.length === 1 ? "circuit stays" : "circuits stay"} in
                  your figures and {confirmed.length === 1 ? "becomes" : "become"} private.
                </p>
                <div className="deck-panel__row">
                  <button type="button" className="btn" onClick={remove}>
                    Delete the deck
                  </button>
                  <button ref={keepRef} type="button" className="btn btn--outline" onClick={() => setDeleting(false)}>
                    Keep it
                  </button>
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </section>
  );
}
