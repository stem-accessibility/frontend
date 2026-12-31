import { useEffect, useId, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ApiError, apiFetch, publicFetch } from "../../../lib/api";
import { readLocalNotes, type StudentNoteItem } from "../../notes/StudentNotesPanel";
import { usePreferences } from "../../preferences/PreferencesProvider";
import { getPublicDeck, type PublicDeck } from "../services/lectureDecks";
import { kindLabel } from "../services/figureKinds";
import {
  buildDeckStudyFiles,
  deckBundleFileName,
  fetchDeckBundleFigures,
} from "../services/deckStudyBundle";
import { downloadBlobFile } from "../../../components/exports/export-utils";
import { zipBlob } from "../../../lib/zip";
import { useOptionalAuth } from "../../../auth/AuthProvider";
import "../components/lectureDecks.css";

const BUNDLE_BUTTONS: { format: "md" | "doc" | "tex"; label: string }[] = [
  { format: "md", label: "Markdown bundle (.zip)" },
  { format: "doc", label: "Word document (.zip)" },
  { format: "tex", label: "LaTeX document (.zip)" },
];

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
  const { prefs } = usePreferences();
  // The checkboxes start from the student's saved settings, and can be changed for this download.
  const [includeNotes, setIncludeNotes] = useState(prefs.downloads.include_notes);
  const [includeSources, setIncludeSources] = useState(prefs.downloads.include_sources);
  useEffect(() => setIncludeNotes(prefs.downloads.include_notes), [prefs.downloads.include_notes]);
  useEffect(() => setIncludeSources(prefs.downloads.include_sources), [prefs.downloads.include_sources]);
  // The student's own notes, by figure, so they show here and not only on each figure's page.
  const [notesBySlug, setNotesBySlug] = useState<Record<string, StudentNoteItem[]>>({});
  const [notesError, setNotesError] = useState(false);
  const userId = user?.id ?? null;
  useEffect(() => {
    if (!deck) return;
    let cancelled = false;
    setNotesError(false);
    if (!userId) {
      const local: Record<string, StudentNoteItem[]> = {};
      for (const d of deck.diagrams) {
        const mine = readLocalNotes(d.public_slug);
        if (mine.length > 0) local[d.public_slug] = mine;
      }
      setNotesBySlug(local);
      return;
    }
    apiFetch<{ notes: (StudentNoteItem & { public_slug: string })[] }>(`/d/${encodeURIComponent(slug)}/notes`)
      .then((res) => {
        if (cancelled) return;
        const by: Record<string, StudentNoteItem[]> = {};
        for (const n of res.notes ?? []) by[n.public_slug] = [...(by[n.public_slug] ?? []), n];
        setNotesBySlug(by);
      })
      .catch(() => !cancelled && (setNotesBySlug({}), setNotesError(true)));
    return () => {
      cancelled = true;
    };
  }, [deck, userId, slug]);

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
      const { figures, failedFigures, notesLoadFailed } = await fetchDeckBundleFigures(deck, !!user, includeNotes);
      if (figures.length === 0) {
        setBundleStatus("");
        setBundleError("Could not load any figures for the study bundle. Please try again.");
        return;
      }
      const filename = deckBundleFileName(deck.title, format);
      downloadBlobFile(filename, zipBlob(buildDeckStudyFiles(format, deck.title, figures, { includeNotes, includeSources })));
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
      {notesError && (
        <p role="status" className="deck-hint">
          Your notes could not be loaded just now, so they are not shown here.
        </p>
      )}
      {n > 0 && (
        <details style={{ marginBottom: 20 }}>
          <summary>Download lecture study bundle (figures, source files &amp; your notes)</summary>
          <p className="deck-hint">Each download is a .zip with the document, and a sources folder holding every figure's own source files (for example Mermaid, CircuiTikZ, data tables and JSON).</p>
          <p style={{ margin: "8px 0 0" }}>
            <label>
              <input type="checkbox" checked={includeNotes} onChange={(e) => setIncludeNotes(e.target.checked)} /> Include my notes
            </label>
            {" "}
            <label>
              <input type="checkbox" checked={includeSources} onChange={(e) => setIncludeSources(e.target.checked)} /> Include source files
            </label>
          </p>
          <ul style={{ listStyle: "none", padding: 0, margin: "8px 0", display: "flex", flexWrap: "wrap", gap: 8 }}>
            {BUNDLE_BUTTONS.slice()
              .sort((x, y) => Number(y.format === prefs.downloads.bundle_format) - Number(x.format === prefs.downloads.bundle_format))
              .map((b) => (
                <li key={b.format}>
                  <button
                    type="button"
                    className={b.format === prefs.downloads.bundle_format ? "btn" : "btn btn--outline"}
                    disabled={bundleBusy}
                    onClick={() => void downloadBundle(b.format)}
                  >
                    {b.label}
                    {b.format === prefs.downloads.bundle_format ? " (your usual)" : ""}
                  </button>
                </li>
              ))}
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
                  {(notesBySlug[d.public_slug]?.length ?? 0) > 0 && (
                    <div className="deck-public__notes">
                      <h4>My notes ({notesBySlug[d.public_slug].length})</h4>
                      <ul>
                        {notesBySlug[d.public_slug].map((n) => (
                          <li key={n.note_id}>
                            {n.target_label ? <strong>{n.target_label}: </strong> : null}
                            {n.body}
                          </li>
                        ))}
                      </ul>
                    </div>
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
