import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import SharingControl from "../components/SharingControl";
import DeckBoxEditor, { type EditBox } from "../components/lecture-decks/DeckBoxEditor";
import DeckReviewCard from "../components/lecture-decks/DeckReviewCard";
import DeckSlidesChanged from "../components/lecture-decks/DeckSlidesChanged";
import { circuitProblems } from "../services/circuits";
import {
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
import type { Sharing } from "../lib/sharing";
import "../components/lecture-decks/lectureDecks.css";
import "../components/access-reps/styles/AccessibleTable.css";

/** How many slides or boxes are worked on at once. */
const AT_ONCE = 3;

const STEPS: { stage: DeckStage; label: string }[] = [
  { stage: "finding", label: "1. Find the circuits" },
  { stage: "boxes", label: "2. Check the boxes" },
  { stage: "review", label: "3. Review and confirm" },
  { stage: "overview", label: "4. Share" },
];

const SLIDE_STATUS: Record<string, string> = {
  new: "Not looked at yet",
  finding: "Looking for circuits…",
  found: "Looked at",
  confirmed: "Boxes checked",
  error: "Couldn't look",
};

const toEditBoxes = (diagrams: DeckDiagram[], page: number): EditBox[] =>
  diagrams
    .filter((d) => d.page === page)
    .map((d) => ({ key: d.diagram_id, diagram_id: d.diagram_id, box: d.box, origin: d.origin }));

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

  const goTo = (next: DeckStage) => {
    setStage(next);
    setStatus("");
    setError("");
    void updateDeck(deckId, { stage: next }).catch(() => undefined);
    headingRef.current?.focus();
  };

  // --- step 1: find the circuits ---------------------------------------------------------------
  const [finding, setFinding] = useState<Set<number>>(new Set());
  const find = async (pages: number[]) => {
    setError("");
    setFinding(new Set(pages));
    let done = 0;
    let found = 0;
    const failed: number[] = [];
    setStatus(`Looking for circuits on ${pages.length} ${pages.length === 1 ? "slide" : "slides"}…`);
    await runLimited(pages, AT_ONCE, async (page) => {
      try {
        const r = await findCircuits(deckId, page);
        found += r.found;
      } catch {
        failed.push(page);
      } finally {
        done += 1;
        setFinding((s) => {
          const next = new Set(s);
          next.delete(page);
          return next;
        });
        setStatus(`Looked at ${done} of ${pages.length} slides.`);
      }
    });
    await reload().catch(() => undefined);
    setStatus(
      `Done. Found ${found} ${found === 1 ? "circuit" : "circuits"}.` +
        (failed.length ? ` Couldn't look at ${failed.length === 1 ? "slide" : "slides"} ${failed.sort((a, b) => a - b).join(", ")}; draw those boxes by hand.` : "")
    );
  };

  // --- step 2: boxes -----------------------------------------------------------------------------
  const [page, setPage] = useState(1);
  const [boxes, setBoxes] = useState<EditBox[]>([]);
  const [boxesDirty, setBoxesDirty] = useState(false);
  const [slideUrl, setSlideUrl] = useState<string | null>(null);
  const [savingBoxes, setSavingBoxes] = useState(false);

  useEffect(() => {
    if (!deck || stage !== "boxes") return;
    setBoxes(toEditBoxes(deck.diagrams, page));
    setBoxesDirty(false);
    // When the slide changes or the deck is reloaded (after a save), start from what is saved.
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
        boxes.map((b) => ({ ...(b.diagram_id ? { diagram_id: b.diagram_id } : {}), box: b.box })),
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
  const [reading, setReading] = useState<Set<string>>(new Set());
  const readOne = useCallback(
    async (d: DeckDiagram) => {
      setReading((s) => new Set(s).add(d.diagram_id));
      try {
        await readBox(deckId, d.diagram_id);
      } finally {
        setReading((s) => {
          const next = new Set(s);
          next.delete(d.diagram_id);
          return next;
        });
        await reload().catch(() => undefined);
      }
    },
    [deckId, reload]
  );

  const readAll = async () => {
    if (!deck) return;
    const todo = deck.diagrams.filter((d) => d.status === "draft" && d.attempts_left > 0);
    setError("");
    setStatus(`Reading ${todo.length} ${todo.length === 1 ? "box" : "boxes"}, ${AT_ONCE} at a time…`);
    let failed = 0;
    await runLimited(todo, AT_ONCE, async (d) => {
      try {
        await readOne(d);
      } catch {
        failed += 1;
      }
    });
    setStatus(`Done reading.${failed ? ` ${failed} ${failed === 1 ? "box" : "boxes"} couldn't be read; see below.` : ""}`);
  };

  const onDiagramChanged = (changed: DeckDiagram) =>
    setDeck((d) =>
      d
        ? {
            ...d,
            diagrams: d.diagrams.map((x) => (x.diagram_id === changed.diagram_id ? { ...x, ...changed } : x)),
          }
        : d
    );

  // --- step 4: share -----------------------------------------------------------------------------
  const [newTitle, setNewTitle] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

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
        state: { message: `Deleted. ${r.diagrams_kept_private} confirmed circuits stay in your STEM images, now private.` },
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
  const notFound = (slide?.regions ?? []).filter((r) => !r.in_scope);
  const unread = deck.diagrams.filter((d) => d.status === "draft" && d.attempts_left > 0).length;
  const confirmed = deck.diagrams.filter((d) => d.status === "confirmed");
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
                onClick={() => goTo(s.stage)}
              >
                {s.label}
              </button>
            </li>
          ))}
        </ol>
      </nav>

      <h2 ref={headingRef} tabIndex={-1}>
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
        <section className="deck-panel" aria-label="Find the circuits">
          <p className="deck-hint">
            The AI model looks at each slide and puts a box around each logic circuit it sees, a few slides
            at a time. You check the boxes in the next step.
          </p>
          <div className="deck-panel__row">
            <button
              type="button"
              className="btn"
              disabled={finding.size > 0}
              onClick={() => find(deck.slides.filter((s) => s.status === "new" || s.status === "error").map((s) => s.page))}
            >
              Find circuits on the slides not looked at yet
            </button>
            <button type="button" className="btn btn--outline" onClick={() => goTo("boxes")}>
              Skip: I&apos;ll draw the boxes
            </button>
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
                  <td>{bySlide.get(s.page)?.length ?? 0}</td>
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
            <button type="button" className="btn" onClick={() => goTo("boxes")}>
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
                    Slide {s.page}: {bySlide.get(s.page)?.length ?? 0} boxes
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
            <button
              type="button"
              className="btn btn--outline"
              disabled={page >= deck.slides.length || savingBoxes}
              onClick={() => void switchSlide(page + 1)}
            >
              Next slide
            </button>
          </div>
          {slide.status === "error" && slide.detect_error && <p className="deck-warning">{slide.detect_error}</p>}
          {notFound.length > 0 && (
            <p className="deck-hint">
              Also on this slide, not logic circuits: {notFound.map((r) => r.what || r.kind).join("; ")}.
            </p>
          )}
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
              onClick={async () => {
                if (boxesDirty && !(await storeBoxes(false))) return;
                goTo("review");
              }}
            >
              Next: review and confirm
            </button>
          </div>
        </section>
      )}

      {stage === "review" && (
        <section className="deck-panel" aria-label="Review and confirm">
          <p className="deck-hint">
            Read each box, check what was read against the slide, correct it, and confirm. Each confirmed
            circuit becomes its own STEM image with its own page, editor and long description.
          </p>
          <div className="deck-panel__row">
            <button type="button" className="btn" onClick={readAll} disabled={unread === 0 || reading.size > 0}>
              Read the {unread} {unread === 1 ? "box" : "boxes"} not read yet
            </button>
          </div>
          {deck.diagrams.length === 0 && <p>No boxes yet. Go back to step 2 and draw them.</p>}
          {[...bySlide.entries()]
            .sort(([a], [b]) => a - b)
            .map(([p, list]) => (
              <div key={p} className="deck-panel">
                {list.map((d, i) => (
                  <DeckReviewCard
                    key={d.diagram_id}
                    deckId={deckId}
                    diagram={d}
                    number={i + 1}
                    busy={reading.has(d.diagram_id)}
                    onChanged={onDiagramChanged}
                    onRead={readOne}
                  />
                ))}
              </div>
            ))}
          <div>
            <button type="button" className="btn" onClick={() => goTo("overview")}>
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
              Students get one page listing each confirmed circuit, with its alt text and a link to every
              accessible version. Confirmed circuits follow the deck: anyone with the link can open them
              while the deck is shared, and they are private when it isn&apos;t. Students don&apos;t need
              an account.
            </p>
            <SharingControl
              sharing={deck.sharing}
              imagePublic={deck.image_public}
              hasImage
              publicPath={publicPath}
              onSave={saveSharing}
              openLabel="Open the student page"
            />
            {confirmed.length === 0 && (
              <p className="deck-warning">No circuits are confirmed yet, so the student page would be empty.</p>
            )}
            {confirmed.length > 0 && (
              <>
                <h4>Confirmed circuits</h4>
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
                <button type="button" className="btn btn--outline" onClick={() => setDeleting(true)}>
                  Delete this deck…
                </button>
              </div>
            ) : (
              <div className="deck-warning" role="group" aria-label="Delete this deck">
                <p>
                  Delete the deck, its slides and its boxes? The student page stops working. The{" "}
                  {confirmed.length} confirmed {confirmed.length === 1 ? "circuit stays" : "circuits stay"} in
                  your STEM images and {confirmed.length === 1 ? "becomes" : "become"} private.
                </p>
                <div className="deck-panel__row">
                  <button type="button" className="btn" onClick={remove}>
                    Delete the deck
                  </button>
                  <button type="button" className="btn btn--outline" onClick={() => setDeleting(false)}>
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
