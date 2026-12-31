import { useEffect, useId, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ApiError, publicFetch } from "../../../lib/api";
import { getPublicDeck, type PublicDeck } from "../services/lectureDecks";
import { kindLabel } from "../services/figureKinds";
import {
  buildDeckStudyLatex,
  buildDeckStudyMarkdown,
  buildDeckStudyWordHtml,
  deckBundleFileName,
  fetchDeckBundleFigures,
} from "../services/deckStudyBundle";
import { downloadTextFile } from "../../../components/exports/export-utils";
import { useOptionalAuth } from "../../../auth/AuthProvider";
import "../components/lectureDecks.css";

/** A picture from the slides, shown only when the TA chose to show them. */
function SlidePicture({ endpoint, label }: { endpoint: string; label: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    publicFetch<{ image_data_url: string }>(endpoint)
      .then((r) => !cancelled && setUrl(r?.image_data_url ?? null))
      .catch(() => !cancelled && setUrl(null));
    return () => {
      cancelled = true;
    };
  }, [endpoint]);
  return url ? <img src={url} alt={label} /> : null;
}

/** The page a TA shares with students: each confirmed figure in a lecture, by slide, with its alt text. */
export default function PublicDeckPage() {
  const id = useId();
  const { slug = "" } = useParams<{ slug: string }>();
  const { user } = useOptionalAuth();
  const [deck, setDeck] = useState<PublicDeck | null>(null);
  const [error, setError] = useState("");
  const [bundleBusy, setBundleBusy] = useState(false);
  const [bundleStatus, setBundleStatus] = useState("");
  const [bundleError, setBundleError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const before = document.title;
    getPublicDeck(slug)
      .then((d) => {
        if (cancelled) return;
        setDeck(d);
        document.title = `${d.title} – figures`;
      })
      .catch((e) => {
        if (cancelled) return;
        // Only a 404 means the link is wrong or no longer shared; anything else is on our side.
        setError(
          e instanceof ApiError && e.status === 404
            ? "This page isn't shared, or the link is wrong. Ask your TA for the link."
            : "This page couldn't be loaded just now. Please try again in a minute."
        );
      });
    return () => {
      cancelled = true;
      document.title = before;
    };
  }, [slug]);

  if (error) {
    return (
      <div className="deck-page">
        <h1>Figures from a lecture</h1>
        <p role="alert">{error}</p>
      </div>
    );
  }
  if (!deck) {
    return (
      <div className="deck-page">
        <p role="status">Loading…</p>
      </div>
    );
  }

  // By slide, in slide order (the server already sorts them): a heading for each slide that has figures.
  const bySlide = new Map<number, PublicDeck["diagrams"]>();
  for (const d of deck.diagrams) bySlide.set(d.page, [...(bySlide.get(d.page) ?? []), d]);
  const n = deck.diagrams.length;

  const downloadBundle = async (format: "md" | "doc" | "tex") => {
    if (bundleBusy || n === 0) return;
    setBundleBusy(true);
    setBundleError("");
    setBundleStatus("Preparing study bundle…");
    try {
      const { figures, failedFigures, notesLoadFailed } = await fetchDeckBundleFigures(deck, !!user);
      if (figures.length === 0) {
        setBundleStatus("");
        setBundleError("Could not load any figures for the study bundle. Please try again.");
        return;
      }
      const filename = deckBundleFileName(deck.title, format);
      if (format === "md") {
        downloadTextFile(filename, buildDeckStudyMarkdown(deck.title, figures), "text/markdown;charset=utf-8");
      } else if (format === "doc") {
        downloadTextFile(filename, buildDeckStudyWordHtml(deck.title, figures), "application/msword;charset=utf-8");
      } else {
        downloadTextFile(filename, buildDeckStudyLatex(deck.title, figures), "application/x-tex;charset=utf-8");
      }
      const warnings: string[] = [];
      if (failedFigures.length > 0) {
        warnings.push(
          `${failedFigures.length} ${failedFigures.length === 1 ? "figure" : "figures"} could not be loaded (${failedFigures.join(", ")})`
        );
      }
      if (notesLoadFailed) {
        warnings.push("some saved study notes could not be loaded");
      }
      if (warnings.length > 0) {
        setBundleStatus("");
        setBundleError(`Downloaded partial study bundle (${filename}), but ${warnings.join(" and ")}.`);
      } else {
        setBundleStatus(`Downloaded study bundle (${filename}).`);
      }
    } catch {
      setBundleStatus("");
      setBundleError("Could not build the study bundle right now. Please try again.");
    } finally {
      setBundleBusy(false);
    }
  };

  return (
    <section className="deck-page" aria-labelledby={`${id}-h`}>
      <h1 id={`${id}-h`}>{deck.title}</h1>
      <p className="deck-hint">
        {n === 0
          ? "No figures have been shared from this lecture yet."
          : `${n} ${n === 1 ? "figure" : "figures"} from ${deck.slides} slides, each with its alt text. Each has a link to its full description and accessible versions. A logic circuit can also be explored part by part, read as a truth table, or downloaded as a tactile graphic or braille file.`}
      </p>
      {n > 0 && (
        <details style={{ marginBottom: 20 }}>
          <summary>Download lecture study bundle (figures, source &amp; your notes)</summary>
          <ul style={{ listStyle: "none", padding: 0, margin: "8px 0", display: "flex", flexWrap: "wrap", gap: 8 }}>
            <li>
              <button type="button" className="btn btn--outline" disabled={bundleBusy} onClick={() => void downloadBundle("md")}>
                Markdown bundle (.md)
              </button>
            </li>
            <li>
              <button type="button" className="btn btn--outline" disabled={bundleBusy} onClick={() => void downloadBundle("doc")}>
                Word document (.doc)
              </button>
            </li>
            <li>
              <button type="button" className="btn btn--outline" disabled={bundleBusy} onClick={() => void downloadBundle("tex")}>
                LaTeX document (.tex)
              </button>
            </li>
          </ul>
          {bundleStatus && (
            <p role="status" className="deck-hint">
              {bundleStatus}
            </p>
          )}
          {bundleError && (
            <p role="alert" style={{ color: "#991b1b" }}>
              {bundleError}
            </p>
          )}
        </details>
      )}
      {[...bySlide.entries()].map(([page, list]) => (
        <section key={page} aria-labelledby={`${id}-s${page}`}>
          <h2 id={`${id}-s${page}`}>Slide {page}</h2>
          <ul className="deck-public__list">
            {list.map((d) => {
              const name = d.title || `${kindLabel(d.kind)} on slide ${d.page}`;
              return (
                <li key={d.diagram_id}>
                  <h3>{name}</h3>
                  <p className="deck-hint">{kindLabel(d.kind)}</p>
                  {d.short_alt && <p>{d.short_alt}</p>}
                  {/* The alt text is right above, so the picture's own alt says only what it is. */}
                  <p>
                    <Link className="btn" to={`/p/${encodeURIComponent(d.public_slug)}`}>
                      Open the accessible versions<span className="sr-only">: {name}</span>
                    </Link>
                  </p>
                  {d.image_endpoint && (
                    <SlidePicture endpoint={d.image_endpoint} label={`The ${kindLabel(d.kind).toLowerCase()} as it is on slide ${d.page}.`} />
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </section>
  );
}
