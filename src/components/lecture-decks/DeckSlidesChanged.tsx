import { useId, useState } from "react";
import { circuitProblems } from "../../services/circuits";
import {
  applyResync,
  cancelResync,
  checkDeck,
  checkDeckFile,
  prepareResync,
  slideList,
  type DeckCheck,
  type LectureDeckDetail,
  type ResyncPlan,
  type ResyncSuggestion,
} from "../../services/lectureDecks";
import "./lectureDecks.css";

type Props = {
  deck: LectureDeckDetail;
  /** The deck after the new slides were applied, and the new slides to look for circuits on. */
  onApplied: (deck: LectureDeckDetail, findOn: number[]) => void;
};

const MATCH_TEXT: Record<string, string> = {
  exact: "same slide, unchanged",
  similar: "looks like an edited version",
  none: "no match found; same page number",
};

/**
 * When the lecture's slides change: check a linked deck for changes, pull the new version (the
 * link again, or a new PDF), check where each slide with boxes went, and apply.
 */
export default function DeckSlidesChanged({ deck, onApplied }: Props) {
  const id = useId();
  const [check, setCheck] = useState<DeckCheck | null>(deck.check ?? null);
  const [file, setFile] = useState<File | null>(null);
  const [plan, setPlan] = useState<ResyncPlan | null>(null);
  const [mapping, setMapping] = useState<ResyncSuggestion[]>([]);
  const [findNew, setFindNew] = useState(true);
  const [waiting, setWaiting] = useState(deck.has_pending_resync);
  const [busy, setBusy] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const linked = deck.source_kind === "link" && !!deck.source_url;

  const run = async (what: string, work: () => Promise<void>) => {
    setBusy(what);
    setError("");
    setStatus("");
    try {
      await work();
    } catch (e) {
      setError(circuitProblems(e).join(" "));
    } finally {
      setBusy("");
    }
  };

  const doCheck = () =>
    run("check", async () => {
      const c = await checkDeck(deck.deck_id, true);
      setCheck(c);
      setStatus(
        c.status === "changed"
          ? `The slides changed: ${slideList(c.changed_slides ?? []).toLowerCase()} with boxes.`
          : c.status === "unchanged"
            ? "The slides with boxes haven't changed."
            : c.status === "unreachable"
              ? `Couldn't open the link: ${c.message ?? "no answer"}.`
              : ""
      );
    });

  const pull = () =>
    run("pull", async () => {
      if (!linked) {
        const why = checkDeckFile(file);
        if (why) throw new Error(why);
      }
      const p = await prepareResync(deck.deck_id, linked && !file ? null : file);
      setPlan(p);
      setWaiting(false);
      setMapping(p.suggestions);
      setStatus(
        p.unchanged
          ? "The new version has the same slides. Nothing needs to change."
          : `The new version has ${p.slides} slides. Check where each slide with boxes went, then apply.`
      );
    });

  const discard = () =>
    run("discard", async () => {
      await cancelResync(deck.deck_id);
      setWaiting(false);
      setPlan(null);
      setMapping([]);
      setStatus("The new version was discarded. Nothing changed.");
    });

  const apply = () =>
    run("apply", async () => {
      if (!plan) return;
      const mapped = new Set(mapping.map((m) => m.new).filter((n): n is number => n !== null));
      const findOn = findNew
        ? Array.from({ length: plan.slides }, (_, i) => i + 1).filter((p) => !mapped.has(p))
        : [];
      const updated = await applyResync(deck.deck_id, mapping, findOn);
      setPlan(null);
      setMapping([]);
      setStatus("The deck now uses the new slides.");
      onApplied(updated, updated.find_on ?? []);
    });

  const setTarget = (old: number, value: string) =>
    setMapping((m) =>
      m.map((s) =>
        s.old === old ? { ...s, new: value === "" ? null : Number(value), changed: value === "" ? true : s.changed } : s
      )
    );

  return (
    <section className="deck-panel" aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`}>When the slides change</h2>
      <p className="deck-hint">
        Boxes on slides that didn&apos;t change keep everything, including confirmation. Boxes on an
        edited slide move with it and are read again. Boxes whose slide is gone are removed; their
        confirmed STEM images are kept.
      </p>

      {!plan && waiting && (
        <div className="deck-warning">
          <p>
            A new version of the slides was pulled but not applied. Pull it again to check the matches,
            or discard it.
          </p>
          <button type="button" className="btn btn--outline" onClick={discard} disabled={!!busy}>
            Discard the waiting version
          </button>
        </div>
      )}
      {!plan && (
        <div className="deck-panel__row">
          {linked && (
            <button type="button" className="btn btn--outline" onClick={doCheck} disabled={!!busy}>
              {busy === "check" ? "Checking…" : "Check the link for changes"}
            </button>
          )}
          <label className="deck-field deck-field--inline">
            <span>{linked ? "Or upload the new PDF" : "New PDF of the slides"}</span>
            <input
              type="file"
              accept="application/pdf,.pdf"
              disabled={!!busy}
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
          </label>
          <button type="button" className="btn" onClick={pull} disabled={!!busy || (!linked && !file)}>
            {busy === "pull" ? "Pulling the slides…" : linked && !file ? "Pull the new version from the link" : "Use this PDF"}
          </button>
        </div>
      )}
      {check?.status === "changed" && !plan && (
        <p className="deck-warning">
          Changed since the last import: {slideList(check.changed_slides ?? [])}.
          {check.slide_count && check.slide_count.then !== check.slide_count.now
            ? ` The deck went from ${check.slide_count.then} to ${check.slide_count.now} slides.`
            : ""}
        </p>
      )}

      {plan && (
        <>
          {mapping.length > 0 ? (
            <table className="styled-table">
              <caption>Where each slide with boxes went</caption>
              <thead>
                <tr>
                  <th scope="col">Old slide</th>
                  <th scope="col">New slide</th>
                  <th scope="col">How it was matched</th>
                </tr>
              </thead>
              <tbody>
                {mapping.map((m) => (
                  <tr key={m.old}>
                    <th scope="row">Slide {m.old}</th>
                    <td>
                      <select
                        aria-label={`New slide for old slide ${m.old}`}
                        value={m.new ?? ""}
                        onChange={(e) => setTarget(m.old, e.target.value)}
                      >
                        <option value="">Gone (remove its boxes)</option>
                        {Array.from({ length: plan.slides }, (_, i) => i + 1).map((p) => (
                          <option key={p} value={p}>
                            Slide {p}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>{MATCH_TEXT[m.match] ?? m.match}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p>No slide in this deck has boxes yet, so nothing needs to be matched.</p>
          )}
          <label className="create-check">
            <input type="checkbox" checked={findNew} onChange={(e) => setFindNew(e.target.checked)} />
            <span>Look for circuits on the new slides</span>
          </label>
          <div className="deck-panel__row">
            <button type="button" className="btn" onClick={apply} disabled={!!busy}>
              {busy === "apply" ? "Applying…" : "Apply the new slides"}
            </button>
            <button type="button" className="btn btn--outline" onClick={discard} disabled={!!busy}>
              Discard the new version
            </button>
          </div>
        </>
      )}

      <p role="status">{status}</p>
      {error && (
        <p role="alert" className="deck-warning">
          {error}
        </p>
      )}
    </section>
  );
}
