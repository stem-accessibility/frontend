import { useEffect, useId, useRef, useState } from "react";
import type { Box } from "../services/lectureDecks";
import { MIN_SIDE as MIN, clampUnit as clamp, describeBox, fixBox, moveBox, newBoxKey } from "./boxGeometry";
import { FIGURE_KINDS, kindLabel } from "../services/figureKinds";
import "./lectureDecks.css";

/** One box being edited. `key` is stable while editing; `diagram_id` is set once it is saved. */
export type EditBox = {
  key: string;
  diagram_id?: string;
  box: Box;
  origin?: "found" | "drawn";
  /** The figure kind (circuit, flowchart, ..., decorative). */
  kind: string;
  /** Set aside: listed apart, not read or confirmed, and can be brought back. */
  skipped: boolean;
  /** The model's few words about it. */
  what?: string | null;
};

type Props = {
  page: number;
  imageUrl: string | null;
  boxes: EditBox[];
  onChange: (boxes: EditBox[]) => void;
  disabled?: boolean;
};

const STEP = 10;

type Drag = { mode: "draw" | "move" | "resize"; key: string; x: number; y: number; orig: Box };

/**
 * Boxes on one slide, to be read as circuits. Drawn and moved with a pointer, moved with the arrow
 * keys and resized with Shift and the arrow keys, or typed as numbers. Positions are in 0 to 1000
 * across and down the slide. Every change is announced in a polite live region.
 */
export default function DeckBoxEditor({ page, imageUrl, boxes, onChange, disabled }: Props) {
  const id = useId();
  const surface = useRef<HTMLDivElement | null>(null);
  const overlays = useRef(new Map<string, HTMLDivElement | null>());
  const drag = useRef<Drag | null>(null);
  const [said, setSaid] = useState("");
  const [focusKey, setFocusKey] = useState<string | null>(null);
  // A mouse can always draw and drag. A finger or pen only does so in touch drawing mode, so that
  // otherwise a phone or zoomed-in page scrolls past the slide as usual.
  const [touchDrawing, setTouchDrawing] = useState(false);
  const canPoint = (e: React.PointerEvent) => e.pointerType === "mouse" || touchDrawing;

  // Focus a box that was just added (by the Add button or by drawing).
  useEffect(() => {
    if (!focusKey) return;
    overlays.current.get(focusKey)?.focus();
    setFocusKey(null);
  }, [focusKey, boxes]);

  const numberOf = (key: string) => boxes.findIndex((b) => b.key === key) + 1;
  const replace = (key: string, box: Box) => onChange(boxes.map((b) => (b.key === key ? { ...b, box } : b)));
  // The message is cleared and set again a moment later, so a screen reader announces a repeat of the
  // same text. The pending timer is cancelled when a newer message replaces it and when the editor is
  // closed, so it never runs against a page that is already gone.
  const sayTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(sayTimer.current), []);
  const say = (text: string) => {
    window.clearTimeout(sayTimer.current);
    setSaid("");
    sayTimer.current = window.setTimeout(() => setSaid(text), 20);
  };

  const change = (key: string, over: Partial<EditBox>) =>
    onChange(boxes.map((b) => (b.key === key ? { ...b, ...over } : b)));

  const setAside = (b: EditBox, n: number) => {
    change(b.key, { skipped: true });
    say(`Box ${n} set aside. It is listed under Set aside, where you can bring it back.`);
  };
  const bringBack = (b: EditBox, n: number) => {
    // A decorative picture brought back has to become something, or there is nothing to do with it.
    change(b.key, { skipped: false, kind: b.kind === "decorative" ? "illustration" : b.kind });
    setFocusKey(b.key);
    say(`Box ${n} brought back${b.kind === "decorative" ? " as an illustration; change its kind if that is wrong" : ""}.`);
  };

  const addButton = useRef<HTMLButtonElement | null>(null);

  const remove = (key: string) => {
    const n = numberOf(key);
    const rest = boxes.filter((b) => b.key !== key);
    onChange(rest);
    // Focus the box that took its place (or the one before it), else Add a box: the removed box's
    // own controls are gone, and focus must not drop to the page (WCAG 2.4.3).
    const neighbour = rest[n - 1] ?? rest[n - 2];
    if (neighbour) setFocusKey(neighbour.key);
    else addButton.current?.focus();
    say(`Box ${n} removed. ${boxes.length - 1} ${boxes.length - 1 === 1 ? "box" : "boxes"} on slide ${page}.`);
  };

  const add = () => {
    const key = newBoxKey();
    const box: Box = [300, 300, 700, 700];
    onChange([...boxes, { key, box, origin: "drawn", kind: "circuit", skipped: false }]);
    setFocusKey(key);
    say(`${describeBox(boxes.length + 1, box)} added. Move it with the arrow keys; resize it with Shift and the arrow keys.`);
  };

  const units = (clientX: number, clientY: number): [number, number] => {
    const r = surface.current?.getBoundingClientRect();
    if (!r || !r.width || !r.height) return [0, 0];
    return [clamp(((clientX - r.left) / r.width) * 1000), clamp(((clientY - r.top) / r.height) * 1000)];
  };

  const startDrag = (e: React.PointerEvent, mode: Drag["mode"], key: string, orig: Box) => {
    if (disabled || e.button !== 0 || !canPoint(e)) return;
    e.preventDefault();
    e.stopPropagation();
    const [x, y] = units(e.clientX, e.clientY);
    drag.current = { mode, key, x, y, orig };
    surface.current?.setPointerCapture?.(e.pointerId);
  };

  const onSurfaceDown = (e: React.PointerEvent) => {
    if (disabled || e.button !== 0 || !canPoint(e)) return;
    const [x, y] = units(e.clientX, e.clientY);
    const key = newBoxKey();
    const box: Box = [x, y, x, y];
    onChange([...boxes, { key, box, origin: "drawn", kind: "circuit", skipped: false }]);
    startDrag(e, "draw", key, box);
  };

  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const [x, y] = units(e.clientX, e.clientY);
    const [x0, y0] = d.orig;
    let next: Box;
    if (d.mode === "move") next = moveBox(d.orig, x - d.x, y - d.y);
    else if (d.mode === "resize") next = [x0, y0, Math.max(x0 + MIN, x), Math.max(y0 + MIN, y)];
    else next = [Math.min(d.x, x), Math.min(d.y, y), Math.max(d.x, x), Math.max(d.y, y)];
    replace(d.key, next.map(clamp) as Box);
  };

  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    const current = boxes.find((b) => b.key === d.key);
    if (!current) return;
    const [x0, y0, x1, y1] = current.box;
    if (d.mode === "draw" && (x1 - x0 < MIN || y1 - y0 < MIN)) {
      // A click, not a drag: no box.
      onChange(boxes.filter((b) => b.key !== d.key));
      return;
    }
    const fixed = fixBox(current.box);
    replace(d.key, fixed);
    const n = numberOf(d.key);
    say(`${describeBox(n, fixed)}${d.mode === "draw" ? " added" : d.mode === "move" ? ", moved" : ", resized"}.`);
    if (d.mode === "draw") setFocusKey(d.key);
  };

  const onBoxKey = (e: React.KeyboardEvent, b: EditBox) => {
    if (disabled || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      remove(b.key);
      return;
    }
    const dir: Record<string, [number, number]> = {
      ArrowLeft: [-STEP, 0],
      ArrowRight: [STEP, 0],
      ArrowUp: [0, -STEP],
      ArrowDown: [0, STEP],
    };
    const v = dir[e.key];
    if (!v) return;
    e.preventDefault();
    const [x0, y0, x1, y1] = b.box;
    const next = e.shiftKey ? fixBox([x0, y0, x1 + v[0], y1 + v[1]]) : moveBox(b.box, v[0], v[1]);
    replace(b.key, next);
    say(`${describeBox(numberOf(b.key), next)}.`);
  };

  const setEdge = (b: EditBox, i: number, value: string) => {
    const n = Number(value);
    if (value === "" || !Number.isFinite(n)) return;
    const next = [...b.box] as Box;
    next[i] = clamp(n);
    replace(b.key, next);
  };

  const hintId = `${id}-hint`;

  return (
    <div className="deck-boxes">
      <p id={hintId} className="deck-hint">
        Put one box around each figure, and choose its kind. Tab to a box, then use the arrow keys to move it.
      </p>
      <details className="deck-more">
        <summary>How to draw, move and resize boxes</summary>
        <p>
          With a mouse, draw a box by dragging on the slide, drag a box to move it, and drag its corner to resize it.
          On a touch screen, turn on Draw with touch first, so the page still scrolls when it is off. Or use Add a
          box. With the keyboard, Tab to a box, then use the arrow keys to move it, Shift and the arrow keys to
          resize it, and Delete to remove it.
        </p>
      </details>

      <div className="deck-boxes__actions">
        <button ref={addButton} type="button" className="btn btn--outline" onClick={add} disabled={disabled}>
          Add a box
        </button>
        <button
          type="button"
          className="btn btn--outline"
          aria-pressed={touchDrawing}
          onClick={() => setTouchDrawing((v) => !v)}
          disabled={disabled}
        >
          Draw with touch
        </button>
      </div>

      <div
        ref={surface}
        className={`deck-boxes__surface${touchDrawing ? " deck-boxes__surface--touch" : ""}${disabled ? " deck-boxes__surface--disabled" : ""}`}
        onPointerDown={onSurfaceDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      >
        {imageUrl ? (
          <img src={imageUrl} alt={`Slide ${page}.`} draggable={false} className="deck-boxes__image" />
        ) : (
          <div className="deck-boxes__placeholder">Loading slide {page}…</div>
        )}
        {boxes.map((b, i) => {
          const [x0, y0, x1, y1] = b.box;
          return (
            <div
              key={b.key}
              ref={(el) => {
                overlays.current.set(b.key, el);
              }}
              className={`deck-boxes__box${b.skipped ? " deck-boxes__box--skipped" : ""}`}
              style={{ left: `${x0 / 10}%`, top: `${y0 / 10}%`, width: `${(x1 - x0) / 10}%`, height: `${(y1 - y0) / 10}%` }}
              tabIndex={disabled ? -1 : 0}
              role="group"
              aria-roledescription="box"
              aria-label={`${describeBox(i + 1, b.box)}, ${kindLabel(b.kind)}${b.skipped ? ", set aside" : ""}`}
              aria-describedby={hintId}
              onKeyDown={(e) => onBoxKey(e, b)}
              onPointerDown={(e) => startDrag(e, "move", b.key, b.box)}
            >
              <span className="deck-boxes__number" aria-hidden="true">
                {i + 1}
              </span>
              <span
                className="deck-boxes__handle"
                aria-hidden="true"
                onPointerDown={(e) => startDrag(e, "resize", b.key, b.box)}
              />
            </div>
          );
        })}
      </div>

      <p className="deck-live" role="status" aria-live="polite" aria-atomic="true">
        {said}
      </p>

      {boxes.length === 0 ? (
        <p>No boxes on this slide yet.</p>
      ) : (
        <>
          {boxes.some((b) => !b.skipped) ? (
            <ol className="deck-boxes__list">
              {boxes.map((b, i) =>
                b.skipped ? null : (
                  <li key={b.key} value={i + 1}>
                    <fieldset disabled={disabled}>
                      <legend>
                        Box {i + 1}
                        {b.origin === "found" ? " (found by the AI model)" : b.origin === "drawn" ? " (drawn by you)" : ""}
                      </legend>
                      <label className="deck-boxes__kind">
                        <span>What kind of figure</span>
                        <select value={b.kind} onChange={(e) => change(b.key, { kind: e.target.value })}>
                          {FIGURE_KINDS.map((k) => (
                            <option key={k.value} value={k.value}>
                              {k.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      
                      {(["Left edge", "Top edge", "Right edge", "Bottom edge"] as const).map((label, k) => (
                        <label key={label} className="deck-boxes__edge">
                          <span>{label}</span>
                          <input
                            type="number"
                            min={0}
                            max={1000}
                            step={STEP}
                            value={b.box[k]}
                            onChange={(e) => setEdge(b, k, e.target.value)}
                            onBlur={() => replace(b.key, fixBox(b.box))}
                          />
                        </label>
                      ))}
                      <button type="button" className="btn btn--outline" onClick={() => setAside(b, i + 1)}>
                        Skip box {i + 1}
                      </button>{" "}
                      <button type="button" className="btn btn--outline" onClick={() => remove(b.key)}>
                        Remove box {i + 1}
                      </button>
                    </fieldset>
                  </li>
                )
              )}
            </ol>
          ) : (
            <p>Every box on this slide is set aside.</p>
          )}
          {boxes.some((b) => b.skipped) && (
            <section aria-labelledby={`${id}-aside`}>
              <h3 id={`${id}-aside`}>Set aside ({boxes.filter((b) => b.skipped).length})</h3>
              <p className="deck-hint">Not read or shared.</p>
              <ul className="deck-boxes__aside">
                {boxes.map((b, i) =>
                  !b.skipped ? null : (
                    <li key={b.key}>
                      Box {i + 1}: {kindLabel(b.kind)}
                      {b.what ? `, ${b.what}` : ""}{" "}
                      <button type="button" className="btn btn--outline" disabled={disabled} onClick={() => bringBack(b, i + 1)}>
                        Bring back box {i + 1}
                      </button>
                    </li>
                  )
                )}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
