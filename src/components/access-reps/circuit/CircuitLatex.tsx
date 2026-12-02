import React, { useId, useState } from "react";
import type { CircuitData } from "../../../types/circuit";
import { downloadTextFile, fileNameBase } from "../../exports/export-utils";
import { svgDataUrl } from "./circuitGraph";
import "../styles/Tactile.css";
import "./circuit.css";

type Props = {
  circuit: CircuitData;
  title?: string | null;
  shortAlt?: string | null;
};

function downloadBase64(fileName: string, base64: string, mime: string) {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * The picture we drew of the circuit: the CircuiTikZ render when the server has TeX, otherwise
 * the tactile schematic, otherwise a list of why neither could be drawn. Shown with <img> only.
 */
export const CircuitPicture: React.FC<{ circuit: CircuitData; shortAlt?: string | null }> = ({
  circuit,
  shortAlt,
}) => {
  const r = circuit.render;
  const label = shortAlt ? `Circuit diagram drawn from the circuit we read. ${shortAlt}` : "Circuit diagram drawn from the circuit we read";
  if (r?.svg_base64) return <img className="circuit-render" src={`data:image/svg+xml;base64,${r.svg_base64}`} alt={label} />;
  if (r?.png_base64) return <img className="circuit-render" src={`data:image/png;base64,${r.png_base64}`} alt={label} />;
  if (circuit.tactile?.schematic_svg) {
    return (
      <img
        className="circuit-render"
        src={svgDataUrl(circuit.tactile.schematic_svg)}
        alt={`Tactile graphic of the circuit we read. ${shortAlt ?? ""}`.trim()}
      />
    );
  }
  const v = circuit.tactile?.violations ?? [];
  return (
    <div className="circuit-no-picture">
      <p>No picture could be drawn for this circuit:</p>
      <ul>
        <li>LaTeX picture: {r?.error || "not available."}</li>
        <li>Tactile graphic: {v.length ? v.join(" ") : "not available."}</li>
      </ul>
      <p>The other views and the description are still complete.</p>
    </div>
  );
};

/** The circuit as a CircuiTikZ LaTeX document: a picture of it, the source, copy and downloads. */
const CircuitLatex: React.FC<Props> = ({ circuit, title, shortAlt }) => {
  const id = useId();
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const doc = circuit.latex?.document ?? "";
  const stem = fileNameBase(title?.trim() || circuit.netlist.title, "circuit");
  const pdf = circuit.render?.pdf_base64;

  const say = (ok: string) => {
    setError("");
    setStatus(ok);
  };
  const fail = (bad: string) => {
    setStatus("");
    setError(bad);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(doc);
      say("Copied the LaTeX code.");
    } catch {
      fail("Could not copy. Select the code below and copy it instead.");
    }
  };

  const save = (what: string, fileName: string, write: () => void) => {
    try {
      write();
      say(`Downloaded ${fileName}.`);
    } catch {
      fail(`Could not download the ${what}. Reload the page and try again.`);
    }
  };

  return (
    <section className="circuit-view" aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`}>LaTeX (CircuiTikZ)</h2>
      <p className="circuit-hint">
        The circuit as a LaTeX document using the CircuiTikZ package, for course notes, slides and
        exams. It compiles on its own with pdflatex or tectonic.
      </p>
      <figure className="circuit-figure">
        <CircuitPicture circuit={circuit} shortAlt={shortAlt} />
        {circuit.render?.available ? (
          <figcaption>Drawn from this LaTeX code.</figcaption>
        ) : (
          circuit.render?.error && <figcaption>{circuit.render.error}</figcaption>
        )}
      </figure>

      {!doc ? (
        <p>No LaTeX code was made for this circuit.</p>
      ) : (
        <>
          <div className="tactile__actions">
            <button type="button" className="btn" onClick={copy}>
              Copy LaTeX code
            </button>
            <button
              type="button"
              className="btn btn--outline"
              onClick={() =>
                save("LaTeX file", `${stem}.tex`, () =>
                  downloadTextFile(`${stem}.tex`, doc, "application/x-tex")
                )
              }
            >
              Download .tex file
            </button>
            {pdf && (
              <button
                type="button"
                className="btn btn--outline"
                onClick={() =>
                  save("PDF", `${stem}.pdf`, () => downloadBase64(`${stem}.pdf`, pdf, "application/pdf"))
                }
              >
                Download PDF
              </button>
            )}
            <span className="tactile__status" role="status">
              {status}
            </span>
            <span className="tactile__status tactile__status--error" role="alert">
              {error}
            </span>
          </div>
          <details className="circuit-latex">
            <summary>Show the LaTeX code</summary>
            <pre tabIndex={0} aria-label="LaTeX code">
              <code>{doc}</code>
            </pre>
          </details>
        </>
      )}
    </section>
  );
};

export default CircuitLatex;
