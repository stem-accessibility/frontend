import React, { useEffect, useId, useMemo, useState } from "react";
import { buildPlainTextFromMarkdown } from "../exports/export-utils";

type Props = {
  /** Markdown or plain text to read aloud. */
  text: string;
  /** Accessible label describing what will be read, e.g. "long description" or "alt text". */
  label: string;
  /** Speed to start at (the student's setting). */
  initialRate?: number;
  /** A larger button, for a student who wants audio first. */
  prominent?: boolean;
};

type SpeakState = "idle" | "speaking" | "paused";

const RATES = [
  { value: 0.75, label: "0.75×" },
  { value: 1, label: "1× (normal)" },
  { value: 1.25, label: "1.25×" },
  { value: 1.5, label: "1.5×" },
  { value: 2, label: "2×" },
];

function supportsSpeechSynthesis(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.speechSynthesis !== "undefined" &&
    typeof SpeechSynthesisUtterance !== "undefined"
  );
}

/** Browser-native Read Aloud controls (no login or network call required). */
const ReadAloudControls: React.FC<Props> = ({ text, label, initialRate = 1, prominent = false }) => {
  const id = useId();
  const [state, setState] = useState<SpeakState>("idle");
  const [rate, setRate] = useState<number>(initialRate);
  const [status, setStatus] = useState("");
  const plainText = useMemo(() => buildPlainTextFromMarkdown(text), [text]);
  const supported = supportsSpeechSynthesis();

  useEffect(() => {
    return () => {
      if (supportsSpeechSynthesis()) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          /* ignore */
        }
      }
    };
  }, [plainText]);

  if (!supported || !plainText) return null;

  const start = () => {
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(plainText);
      utterance.rate = rate;
      utterance.onend = () => {
        setState("idle");
        setStatus(`Finished reading ${label}.`);
      };
      utterance.onerror = () => {
        setState("idle");
        setStatus(`Stopped reading ${label}.`);
      };
      window.speechSynthesis.speak(utterance);
      setState("speaking");
      setStatus(`Reading ${label} aloud.`);
    } catch {
      setState("idle");
      setStatus("Could not start audio playback in this browser.");
    }
  };

  const pause = () => {
    try {
      window.speechSynthesis.pause();
      setState("paused");
      setStatus(`Paused reading ${label}.`);
    } catch {
      stop();
    }
  };

  const resume = () => {
    try {
      window.speechSynthesis.resume();
      setState("speaking");
      setStatus(`Resumed reading ${label}.`);
    } catch {
      start();
    }
  };

  const stop = () => {
    try {
      window.speechSynthesis.cancel();
    } catch {
      /* ignore */
    }
    setState("idle");
    setStatus(`Stopped reading ${label}.`);
  };

  const rateId = `${id}-rate`;

  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        gap: 8,
        marginBottom: 12,
      }}
      role="group"
      aria-label={`Audio playback for ${label}`}
      className={prominent ? "read-aloud read-aloud--prominent" : "read-aloud"}
    >
      {state === "idle" && (
        <button type="button" className={prominent ? "btn" : "btn btn--outline"} onClick={start}>
          Read {label} aloud
        </button>
      )}
      {state === "speaking" && (
        <>
          <button type="button" className="btn btn--outline" onClick={pause}>
            Pause reading
          </button>
          <button type="button" className="btn btn--outline" onClick={stop}>
            Stop reading
          </button>
        </>
      )}
      {state === "paused" && (
        <>
          <button type="button" className="btn btn--outline" onClick={resume}>
            Resume reading
          </button>
          <button type="button" className="btn btn--outline" onClick={stop}>
            Stop reading
          </button>
        </>
      )}

      <label htmlFor={rateId} style={{ fontSize: 14 }}>
        Speed:
      </label>
      <select
        id={rateId}
        value={rate}
        onChange={(e) => setRate(Number(e.target.value))}
        style={{ padding: "4px 6px" }}
      >
        {RATES.map((r) => (
          <option key={r.value} value={r.value}>
            {r.label}
          </option>
        ))}
      </select>

      {status && (
        <span role="status" style={{ fontSize: 13 }}>
          {status}
        </span>
      )}
    </div>
  );
};

export default ReadAloudControls;
