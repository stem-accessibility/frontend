import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { FlowchartData } from "../../types/types";
import type { BrailleDocument } from "../../braille/document";
import { BRF_MIME, stemImageBraille, mathInStemImage, nemethForMath } from "../../braille/stemImage";
import { downloadTextFile, fileNameBase } from "../exports/export-utils";
import "./styles/Braille.css";

type Props = {
  data: FlowchartData;
  title?: string | null;
  shortAlt?: string | null;
  summary?: string | null;
  /** Include the numbered tactile graphic's key. */
  includeKey: boolean;
  /** Shared page address, for the transcriber's note. */
  shareUrl?: string | null;
};

/**
 * Braille view: a .brf file of the STEM image's text for braille displays, notetakers and
 * embossers, plus a page-by-page preview for proofreading.
 */
export default function BrailleView({ data, title, shortAlt, summary, includeKey, shareUrl }: Props) {
  // Math is converted to Nemeth by an engine loaded only when the text has math in it.
  const texs = useMemo(
    () => mathInStemImage({ data, title, shortAlt, summary, includeKey }),
    [data, title, shortAlt, summary, includeKey]
  );
  const texKey = texs.join("\u0000");
  const [math, setMath] = useState<{ key: string; map: Map<string, string | null> } | null>(null);
  useEffect(() => {
    if (!texs.length) return;
    let live = true;
    nemethForMath(texs).then((map) => live && setMath({ key: texKey, map }));
    return () => {
      live = false;
    };
    // texKey stands for texs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [texKey]);
  const mathMap = math?.key === texKey ? math.map : undefined;
  // True while the math is being converted; the preview shows LaTeX until then.
  const converting = texs.length > 0 && !mathMap;

  const doc = useMemo(
    () => stemImageBraille({ data, title, shortAlt, summary, includeKey, source: shareUrl, math: mathMap }),
    [data, title, shortAlt, summary, includeKey, shareUrl, mathMap]
  );
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [waiting, setWaiting] = useState(false);
  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    []
  );
  const id = useId();
  const pages = doc.pages.length;

  // The button is always available and keeps its name. If the math is not converted yet, a click
  // waits for it (as Export does), says so once, and then downloads.
  const download = async () => {
    if (waiting) return;
    let file: BrailleDocument = doc;
    let map = mathMap;
    if (texs.length && !map) {
      setWaiting(true);
      setError("");
      setStatus("Preparing the math. The download will start when it is ready.");
      map = await nemethForMath(texs);
      if (!mounted.current) return;
      setMath({ key: texKey, map });
      setWaiting(false);
      file = stemImageBraille({ data, title, shortAlt, summary, includeKey, source: shareUrl, math: map });
    }
    const fileName = `${fileNameBase(title)}.brf`;
    const n = file.pages.length;
    // The file's transcriber's note says the same; null means the engine could not convert it.
    const asLatex = map ? [...map.values()].some((nemeth) => nemeth === null) : false;
    try {
      downloadTextFile(fileName, file.brf, BRF_MIME);
      setError("");
      setStatus(
        `Downloaded ${fileName}, ${n} braille ${n === 1 ? "page" : "pages"}.` +
          (asLatex ? " Some math could not be converted and is written as LaTeX." : "")
      );
    } catch {
      setStatus("");
      setError("Could not download the braille file. Reload the page and try again.");
    }
  };

  const parts = ["the title", "a transcriber’s note"];
  if (shortAlt?.trim()) parts.push("the alt text");
  if (summary?.trim()) parts.push("the long description");
  if (includeKey && data.nodes.length) parts.push("the key to the tactile graphic");
  const contents = parts.slice(0, -1).join(", ") + " and " + parts[parts.length - 1];

  return (
    <div className="braille-view">
      <p>
        A braille file (.brf) for a braille display, braille notetaker or embosser. It has {contents},
        in uncontracted Unified English Braille, 40 cells by 25 lines per page.
        {texs.length > 0 && " Math is in Nemeth Code."}
      </p>
      <div className="braille-view__actions">
        <button type="button" className="btn" onClick={download}>
          Download braille file (.brf)
        </button>
        <span role="status" aria-live="polite">
          {status}
        </span>
        <span className="braille-view__error" role="alert">
          {error}
        </span>
      </div>
      <p className="braille-view__note">
        Made automatically and not yet checked by a braille transcriber. If something reads wrong,
        please report it.
        {doc.unknown.length > 0 &&
          ` ${doc.unknown.length === 1 ? "One character" : `${doc.unknown.length} characters`} (${doc.unknown.join(" ")}) could not be shown in braille and appear as a full cell.`}
      </p>

      {/* aria-busy is on the preview, which changes when the math arrives, and not on a container
          of the status line, whose "Preparing the math" message screen readers could then hold. */}
      <details className="braille-view__preview" aria-busy={converting || undefined}>
        <summary>
          Preview ({pages} {pages === 1 ? "page" : "pages"})
        </summary>
        {doc.pages.map((lines, i) => (
          <figure key={i} className="braille-view__page">
            <figcaption id={`${id}-page-${i}`}>
              Page {i + 1} of {pages}
            </figcaption>
            {/* A named, focusable region so keyboard users can scroll a page wider than the screen. */}
            <pre role="region" tabIndex={0} aria-labelledby={`${id}-page-${i}`}>
              {lines.join("\n")}
            </pre>
          </figure>
        ))}
      </details>
    </div>
  );
}
