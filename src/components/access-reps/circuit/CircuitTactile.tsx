import React, { useId, useState } from "react";
import type { CircuitData } from "../../../types/circuit";
import { buildBrailleDocument } from "../../../braille/document";
import { BRF_MIME, CIRCUIT_KEY_INTRO } from "../../../braille/stemImage";
import { downloadTextFile, fileNameBase } from "../../exports/export-utils";
import { svgDataUrl } from "./circuitGraph";
import "../styles/Tactile.css";
import "./circuit.css";

type Props = {
  circuit: CircuitData;
  title?: string | null;
  shortAlt?: string | null;
};

/**
 * The backend's raised-line schematic and its key page, for swell paper. Both SVGs are shown
 * through <img src="data:…">, so nothing in them runs or joins the page's markup.
 */
const CircuitTactile: React.FC<Props> = ({ circuit, title, shortAlt }) => {
  const id = useId();
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const t = circuit.tactile;
  const name = title?.trim() || circuit.netlist.title?.trim() || "";
  const stem = fileNameBase(name, "circuit");
  const keyLines = t?.key ?? [];

  const run = (what: string, fileName: string, save: () => void) => {
    try {
      save();
      setError("");
      setStatus(`Downloaded ${fileName}.`);
    } catch {
      setStatus("");
      setError(`Could not download the ${what}. Reload the page and try again.`);
    }
  };

  const heading = (
    <h2 id={`${id}-h`} className="circuit-view__title">
      Tactile graphic
    </h2>
  );

  if (!t || !t.schematic_svg) {
    const reasons = t?.violations?.length ? t.violations : ["No reason was given."];
    return (
      <section className="circuit-view" aria-labelledby={`${id}-h`}>
        {heading}
        <p>This circuit can't be printed as a tactile graphic yet:</p>
        <ul>
          {reasons.map((v, i) => (
            <li key={i}>{v}</li>
          ))}
        </ul>
      </section>
    );
  }

  const schematic = t.schematic_svg;
  const keySvg = t.key_svg;

  return (
    <section className="circuit-view tactile" aria-labelledby={`${id}-h`}>
      {heading}
      <p className="tactile__hint">
        A raised-line version for swell paper: print the graphic and its key page on the coated side
        with a laser printer at 100% (not “fit to page”), then pass each sheet through a fuser.
      </p>

      <div className="tactile__actions">
        <button
          type="button"
          className="btn"
          onClick={() =>
            run("tactile graphic", `${stem}-tactile.svg`, () =>
              downloadTextFile(`${stem}-tactile.svg`, schematic, "image/svg+xml")
            )
          }
        >
          Download tactile graphic (SVG)
        </button>
        {keySvg && (
          <button
            type="button"
            className="btn btn--outline"
            onClick={() =>
              run("key page", `${stem}-tactile-key.svg`, () =>
                downloadTextFile(`${stem}-tactile-key.svg`, keySvg, "image/svg+xml")
              )
            }
          >
            Download key page (SVG)
          </button>
        )}
        {keyLines.length > 0 && (
          <button
            type="button"
            className="btn btn--outline"
            onClick={() =>
              run("braille key", `${stem}-tactile-key.brf`, () => {
                const doc = buildBrailleDocument({
                  title: name ? `${name}: tactile graphic key` : "Tactile graphic key",
                  keyLines,
                  keyIntro: CIRCUIT_KEY_INTRO,
                });
                downloadTextFile(`${stem}-tactile-key.brf`, doc.brf, BRF_MIME);
              })
            }
          >
            Download braille key (.brf)
          </button>
        )}
        <span className="tactile__status" role="status">
          {status}
        </span>
        <span className="tactile__status tactile__status--error" role="alert">
          {error}
        </span>
      </div>

      <div className="circuit-tactile-pair">
        <figure>
          <div className="tactile__page" role="region" aria-label="Tactile graphic preview" tabIndex={0}>
            <img
              src={svgDataUrl(schematic)}
              alt={`Tactile graphic. ${shortAlt ?? ""}`.trim()}
              className="circuit-render"
            />
          </div>
          <figcaption>Graphic</figcaption>
        </figure>
        {keySvg && (
          <figure>
            <div className="tactile__page" role="region" aria-label="Key page preview" tabIndex={0}>
              <img
                src={svgDataUrl(keySvg)}
                alt="Key page for the tactile graphic: the braille labels used, with what each means. The same key follows as text."
                className="circuit-render"
              />
            </div>
            <figcaption>Key page</figcaption>
          </figure>
        )}
      </div>

      {keyLines.length > 0 && (
        <>
          <h3>Key</h3>
          <ul className="circuit-key">
            {keyLines.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ul>
        </>
      )}
      {t.violations.length > 0 && (
        <>
          <h3>Check before printing</h3>
          <ul>
            {t.violations.map((v, i) => (
              <li key={i}>{v}</li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
};

export default CircuitTactile;
