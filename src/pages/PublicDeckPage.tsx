import { useEffect, useId, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ApiError, publicFetch } from "../lib/api";
import { getPublicDeck, type PublicDeck } from "../services/lectureDecks";
import "../components/lecture-decks/lectureDecks.css";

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

/** The page a TA shares with students: each confirmed circuit in a lecture, with its alt text. */
export default function PublicDeckPage() {
  const id = useId();
  const { slug = "" } = useParams<{ slug: string }>();
  const [deck, setDeck] = useState<PublicDeck | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    const before = document.title;
    getPublicDeck(slug)
      .then((d) => {
        if (cancelled) return;
        setDeck(d);
        document.title = `${d.title} – circuits`;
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
        <h1>Circuits from a lecture</h1>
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

  return (
    <section className="deck-page" aria-labelledby={`${id}-h`}>
      <h1 id={`${id}-h`}>{deck.title}</h1>
      <p className="deck-hint">
        {deck.diagrams.length === 0
          ? "No circuits have been shared from this lecture yet."
          : `${deck.diagrams.length} ${deck.diagrams.length === 1 ? "circuit" : "circuits"} from ${deck.slides} slides. Open one to explore it part by part, read its truth table, or download a tactile graphic or braille file.`}
      </p>
      <ol className="deck-public__list">
        {deck.diagrams.map((d) => {
          const name = d.title || `Circuit on slide ${d.page}`;
          return (
            <li key={d.diagram_id}>
              <h2>
                <Link to={`/p/${encodeURIComponent(d.public_slug)}`}>{name}</Link>
              </h2>
              <p>Slide {d.page}.</p>
              {d.short_alt && <p>{d.short_alt}</p>}
              {/* The alt text is right above, so the picture's own alt says only what it is. */}
              {d.image_endpoint && <SlidePicture endpoint={d.image_endpoint} label={`The circuit as drawn on slide ${d.page}.`} />}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
