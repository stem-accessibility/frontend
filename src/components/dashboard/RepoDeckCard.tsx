// A shared lecture deck in the public list: one item, linking to its student page.
import { useId } from "react";
import { Link } from "react-router-dom";
import "./dashboard.css";

export type RepoDeckRow = {
  item_type: "deck";
  deck_id: string;
  title?: string | null;
  public_slug: string;
  published_at?: string | null;
  images: number;
};

export default function RepoDeckCard({ deck }: { deck: RepoDeckRow }) {
  const titleId = useId();
  const path = `/d/${encodeURIComponent(deck.public_slug)}`;
  const publicUrl = `${window.location.origin}${path}`;
  return (
    <article className="repo-card" aria-labelledby={titleId}>
      <div className="repo-card__body">
        <div className="repo-card__top">
          <h2 className="repo-card__title" id={titleId}>
            <Link className="repo-card__link" to={path}>
              {deck.title || "Untitled deck"}
            </Link>
          </h2>
          <div className="repo-card__meta">
            <span className="repo-chip repo-chip--public" title="Visible in public repository">
              ✓ Public example
            </span>
            <span className="repo-chip">Slide deck</span>
            {deck.published_at ? (
              <span className="repo-muted">Published {new Date(deck.published_at).toLocaleString()}</span>
            ) : null}
          </div>
        </div>
        <p className="repo-card__summary">
          {deck.images} {deck.images === 1 ? "figure" : "figures"}, each with alt text and its accessible versions.
        </p>
        <div className="repo-card__actions">
          <button className="action action--ghost" type="button" onClick={() => navigator.clipboard.writeText(publicUrl)}>
            Copy link
          </button>
        </div>
      </div>
    </article>
  );
}
