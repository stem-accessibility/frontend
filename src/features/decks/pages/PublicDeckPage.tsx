import { useEffect, useId, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ApiError, publicFetch } from "../../../lib/api";
import { getPublicDeck, type PublicDeck } from "../services/lectureDecks";
import { kindLabel } from "../services/figureKinds";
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
  const [deck, setDeck] = useState<PublicDeck | null>(null);
  const [error, setError] = useState("");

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

  return (
    <section className="deck-page" aria-labelledby={`${id}-h`}>
      <h1 id={`${id}-h`}>{deck.title}</h1>
      <p className="deck-hint">
        {n === 0
          ? "No figures have been shared from this lecture yet."
          : `${n} ${n === 1 ? "figure" : "figures"} from ${deck.slides} slides, each with its alt text. Each has a link to its full description and accessible versions. A logic circuit can also be explored part by part, read as a truth table, or downloaded as a tactile graphic or braille file.`}
      </p>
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
