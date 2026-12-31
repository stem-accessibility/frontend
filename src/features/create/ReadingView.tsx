// What a person sees while a picture is being read on Create: the picture they chose, one plain
// status line (announced), a seconds counter (not announced) and what the reading will make for
// that kind of image. It is only a view of the state; the reading itself lives in the panel that
// starts it. Used by every kind of picture that Create reads.
import { useEffect, useId, useState } from "react";
import "./ReadingView.css";

type Props = {
  file: File | null;
  /** True from pressing the button until the reading ends or fails. */
  busy: boolean;
  /** One short sentence for what is happening now, or the reason it failed. Empty shows nothing. */
  status: string;
  error?: boolean;
  /** What the reading will make, in plain words, one per item. */
  makes: string[];
};

/** Whole seconds since `active` last became true. Not a live region: nothing here is announced. */
function useElapsedSeconds(active: boolean): number {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!active) return;
    setSeconds(0);
    const started = Date.now();
    const id = window.setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => window.clearInterval(id);
  }, [active]);
  return seconds;
}

function usePictureUrl(file: File | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file || typeof URL.createObjectURL !== "function") {
      setUrl(null);
      return;
    }
    const made = URL.createObjectURL(file);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [file]);
  return url;
}

export default function ReadingView({ file, busy, status, error = false, makes }: Props) {
  const id = useId();
  const url = usePictureUrl(file);
  const seconds = useElapsedSeconds(busy);
  // Shown while reading and after a failure; once it works the page moves on.
  if (!busy && !status) return null;

  return (
    <section className="reading-view" aria-labelledby={`${id}-heading`} aria-busy={busy}>
      <h2 id={`${id}-heading`} className="reading-view__heading">
        {error ? "Reading did not finish" : "Reading your picture"}
      </h2>
      {url && file && (
        <img className="reading-view__picture" src={url} alt={`The picture you chose: ${file.name}`} />
      )}
      {/* One live region: the status, announced when it changes. The counter is only for the eye. */}
      <p
        className={error ? "reading-view__status reading-view__status--error" : "reading-view__status"}
        role={error ? "alert" : "status"}
      >
        {status}
      </p>
      {busy && (
        <p className="reading-view__timer" aria-hidden="true">
          {seconds} s
        </p>
      )}
      {makes.length > 0 && (
        <>
          <h3 className="reading-view__subheading">What this will make</h3>
          <ul className="reading-view__makes">
            {makes.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
