// A lecture deck in "My STEM images": one card for the deck, not one per image. Its images are on the deck page.
import { useId } from "react";
import { Link } from "react-router-dom";
import type { LectureDeck } from "../../features/decks/services/lectureDecks";
import FlowchartThumbnail from "./FlowchartThumbnail";
import type { FlowchartRow } from "./FlowchartCard";
import "./dashboard.css";

const SHARING_TEXT = { private: "Private", link: "Anyone with the link", public: "Public" } as const;

export default function DeckCard({ deck, matches, first }: { deck: LectureDeck; matches?: number; /** The deck's first accessible image (the one on the earliest slide), shown as its picture. */ first?: FlowchartRow }) {
  const titleId = useId();
  const n = deck.counts.confirmed;
  const sharing = deck.public_slug && deck.sharing !== "private" ? deck.sharing : "private";
  return (
    <article className="flowchart-card" aria-labelledby={titleId}>
      {first && <FlowchartThumbnail flowchartId={first.flowchart_id} hasImage={first.has_image} className="flowchart-card__thumb" />}
      <div className="flowchart-card__body">
        <div className="flowchart-card__header">
          <div className="flowchart-card__meta">
            <h2 className="flowchart-card__title" id={titleId}>
              <Link to={`/lecture-decks/${encodeURIComponent(deck.deck_id)}`}>{deck.title || "Untitled deck"}</Link>
            </h2>
            <div className="flowchart-card__chips">
              <span className="flowchart-card__muted">Slide deck</span>
              <span className="flowchart-card__muted">
                {deck.counts.slides} {deck.counts.slides === 1 ? "slide" : "slides"}, {n} {n === 1 ? "image" : "images"}
              </span>
              <span className="flowchart-card__muted">{SHARING_TEXT[sharing as keyof typeof SHARING_TEXT]}</span>
              {deck.created_at && (
                <span className="flowchart-card__muted">Created {new Date(deck.created_at).toLocaleString()}</span>
              )}
            </div>
            {matches !== undefined && matches > 0 && (
              <p className="flowchart-card__muted">
                {matches} {matches === 1 ? "match" : "matches"} inside
              </p>
            )}
          </div>
        </div>
        <p>
          <Link to={`/lecture-decks/${encodeURIComponent(deck.deck_id)}`}>
            Open the deck<span className="sr-only">: {deck.title || "Untitled deck"}</span>
          </Link>
          {deck.public_slug && sharing !== "private" && (
            <>
              {" "}
              <Link to={`/d/${encodeURIComponent(deck.public_slug)}`}>
                Accessible page<span className="sr-only"> for {deck.title || "Untitled deck"}</span>
              </Link>
            </>
          )}
        </p>
      </div>
    </article>
  );
}
