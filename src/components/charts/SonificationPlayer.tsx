// src/components/charts/SonificationPlayer.tsx
import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { ParsedDataset, SonificationConfig } from "../../types/types";
import { estimateSeconds, prepareSonification, stopSonification } from "../../sonification/erieClient";
import { describeSonification } from "../../sonification/describe";
import "./SonificationPlayer.css";

interface Props {
  dataset: ParsedDataset | null;
  config: SonificationConfig;
  disabled?: boolean;
  /** How long to wait for playback to finish before giving up. Tests set it; otherwise it is
   * worked out from what Erie will say and play (playbackLimitMs below). */
  playbackLimitMs?: number;
}

/**
 * Erie waits for each spoken part to end and never hears that it failed, so when the browser's
 * speech fails (no voices) or is cancelled, its promise never settles. The player stops waiting
 * after twice the expected length plus a margin, and never sooner than 30 seconds, so a long
 * title or a slow voice is not cut off.
 */
export function playbackLimitMs(expectedSeconds: number): number {
  return Math.max(30_000, Math.round((2 * expectedSeconds + 15) * 1000));
}

const isEditable = (el: EventTarget | null) =>
  el instanceof HTMLElement &&
  (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));

export function SonificationPlayer({ dataset, config, disabled, playbackLimitMs: limitOverride }: Props) {
  const [playing, setPlaying] = useState(false);
  // "Playing…" goes to a polite status and problems to an alert. The button label stays the
  // same, so screen readers announce the state once.
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const headingId = useId();
  const hintId = useId();
  const sectionRef = useRef<HTMLElement>(null);
  // Set while playing: ends the wait for playback when the reader asks to stop.
  const stopRef = useRef<(() => void) | null>(null);
  // The same information in words, for readers who cannot hear the sound.
  const description = useMemo(() => describeSonification(dataset, config), [dataset, config]);

  const handleStop = () => {
    stopSonification();
    stopRef.current?.();
  };

  // Leaving the page while it plays stops the sound and ends the wait, which removes the
  // player's key and focus listeners.
  useEffect(
    () => () => {
      if (stopRef.current) {
        stopSonification();
        stopRef.current();
      }
    },
    []
  );

  const handlePlay = async () => {
    if (playing) return;
    if (!dataset || !config.valueColumn) {
      setError("Upload a CSV and choose a value column first.");
      return;
    }
    setError("");
    setPlaying(true);
    setStatus("Playing…");

    // A stop can come while the sonification is still being prepared, before anything plays.
    let stopRequested = false;
    let resolveStop = () => {};
    const stopped = new Promise<"stopped">((resolve) => {
      resolveStop = () => {
        stopRequested = true;
        resolve("stopped");
      };
    });
    stopRef.current = resolveStop;

    // Erie stops the sound when "x" is pressed anywhere on the page, even while typing in a text
    // field (WCAG 2.1.4). This listener is added before Erie adds its own, so it runs first: an
    // "x" from inside this player stops playback; any other "x" is kept from reaching Erie.
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "x") return;
      const inPlayer = sectionRef.current?.contains(event.target as Node) && !isEditable(event.target);
      if (inPlayer) handleStop();
      else event.stopImmediatePropagation();
    };
    window.addEventListener("keypress", onKey);

    // Playback also stops when the reader turns to something else: Escape, or focus moving to a
    // control outside the player (Tab, or a screen reader moving to another link or button).
    // A page cannot hear a screen reader's own commands, so reading on with the virtual cursor
    // without moving focus does not stop it. Clicking plain text moves focus to no control, so
    // a mouse user can keep listening while reading.
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") handleStop();
    };
    const onFocusOut = (event: FocusEvent) => {
      const next = event.relatedTarget as Node | null;
      if (next && !sectionRef.current?.contains(next)) handleStop();
    };
    const section = sectionRef.current;
    window.addEventListener("keydown", onEscape);
    section?.addEventListener("focusout", onFocusOut);

    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const prepared = await prepareSonification(dataset, config);
      if (stopRequested) {
        setStatus("Stopped.");
        return;
      }
      const limit = limitOverride ?? playbackLimitMs(estimateSeconds(prepared.steps));
      const timedOut = new Promise<"timeout">((resolve) => {
        timer = setTimeout(() => resolve("timeout"), limit);
      });
      const play = prepared.play().then(() => "done" as const);
      play.catch(() => {}); // a failure after the player stopped waiting is not shown
      const outcome = await Promise.race([play, stopped, timedOut]);
      if (outcome === "timeout") {
        stopSonification();
        setStatus("");
        setError(
          "Playback was stopped because it ran much longer than expected. Try again, or read the description above."
        );
      } else {
        setStatus(outcome === "stopped" ? "Stopped." : "");
      }
    } catch (e) {
      console.error("[SonificationPlayer] Error:", e);
      setStatus("");
      setError("Something went wrong while playing audio.");
    } finally {
      clearTimeout(timer);
      window.removeEventListener("keypress", onKey);
      window.removeEventListener("keydown", onEscape);
      section?.removeEventListener("focusout", onFocusOut);
      stopRef.current = null;
      setPlaying(false);
    }
  };

  return (
    <section className="card" aria-labelledby={headingId} ref={sectionRef}>
      <h2 id={headingId}>Sonification</h2>
      {description && (
        <>
          <h3>What you will hear</h3>
          <p>{description}</p>
        </>
      )}
      <div className="sonification__controls">
        {/* aria-disabled (not disabled) keeps keyboard focus on a button when its state changes. */}
        <button
          type="button"
          onClick={handlePlay}
          disabled={disabled}
          aria-disabled={playing || undefined}
          aria-describedby={hintId}
        >
          Play sonification
        </button>
        <button type="button" onClick={() => playing && handleStop()} aria-disabled={!playing || undefined}>
          Stop sonification
        </button>
      </div>
      {/* Read with the Play button (aria-describedby), so Tab users hear how to stop it. */}
      <p className="hint" id={hintId}>
        Audio is generated in your browser using Erie. To stop it, use the Stop button, press
        Escape, or move to another control.
      </p>
      <div className="hint" role="status">
        {status}
      </div>
      {/* "Error:" is part of the text, not CSS generated content, so screen readers say it too. */}
      <div className="sonification__error" role="alert">
        {error && `Error: ${error}`}
      </div>
    </section>
  );
}
