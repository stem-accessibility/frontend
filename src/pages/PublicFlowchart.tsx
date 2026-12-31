import React, { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";

import RepresentationBrowser from "../components/access-reps/RepresentationBrowser";
import { formatPageTitle } from "../app/pageTitles";
import { useDocumentTitle } from "../lib/useDocumentTitle";
import { useAuth } from "../auth/AuthProvider";
import { apiFetch } from "../lib/api";
import StudentNotesPanel from "../features/notes/StudentNotesPanel";
import { loadFigureNotes } from "../features/notes/noteStore";
import BackToOriginal from "../features/diff/BackToOriginal";
import CompareWithOriginal from "../features/diff/CompareWithOriginal";
import DiagramQaPanel from "../features/qa/DiagramQaPanel";


interface PublicFlowchartResponse {
  public_slug: string;
  flowchart_id?: string;
  json_data: any;
  summary: string;
  has_image: boolean;
  image_mime?: string | null;
  published_at?: string | null;
  short_alt?: string;
  title?: string | null;
  flowchart_type?: string | null;
  cloned_from_slug?: string | null;
  /** The shared lecture deck this figure belongs to, so there is a way back to it. */
  deck?: { title: string; public_slug: string; page: number } | null;
}

function formatDateTime(iso?: string | null) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "numeric",
    minute: "2-digit",
  });
}


const PublicFlowchart: React.FC = () => {
  const { public_slug } = useParams<{ public_slug: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isLoading: authLoading } = useAuth();

  const [data, setData] = useState<PublicFlowchartResponse | null>(null);
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cloning, setCloning] = useState(false);
  const [cloneError, setCloneError] = useState<string | null>(null);

  // Once loaded, the tab and screen readers name the figure itself.
  useDocumentTitle(data?.title?.trim() ? formatPageTitle(data.title.trim()) : null);

  const API_URL = import.meta.env.VITE_API_URL;

  useEffect(() => {
    if (!public_slug) return;

    const run = async () => {
      try {
        setError(null);
        setData(null);
        setImageDataUrl(null);

        // Fetch public flowchart
        const res = await fetch(`${API_URL}/p/${encodeURIComponent(public_slug)}`);
        if (!res.ok) {
          throw new Error(`Figure not found`);
        }

        const fc: PublicFlowchartResponse = await res.json();
        if ((fc as any).error) {
          throw new Error((fc as any).error);
        }

        setData(fc);

        // Fetch image only if it exists
        if (fc.has_image) {
          const imgRes = await fetch(
            `${API_URL}/p/${encodeURIComponent(public_slug)}/image`
          );
          if (imgRes.ok) {
            const img = await imgRes.json();
            setImageDataUrl(img?.image_data_url ?? null);
          }
        }
      } catch (err: any) {
        console.error("Public flowchart load error:", err);
        setError(err.message || "Failed to load figure");
      }
    };

    run();
  }, [public_slug, API_URL]);

  if (error) {
    return (
      <div role="alert" style={{ maxWidth: "1100px", margin: "0 auto" }}>
        <h1>This figure is not available</h1>
        <p>It may have been removed, or its owner may have stopped sharing it.</p>
      </div>
    );
  }

  if (!data) {
    return <p role="status">Loading figure…</p>;
  }
const publishedLabel = formatDateTime(data.published_at);

  const handleClone = async () => {
    if (!public_slug || cloning) return;
    setCloning(true);
    setCloneError(null);
    try {
      const cloned = await apiFetch<{ flowchart_id: string; flowchart_type?: string }>(
        `/p/${encodeURIComponent(public_slug)}/clone`,
        { method: "POST" }
      );
      if (cloned.flowchart_type === "chart") {
        navigate(`/charts?row=${encodeURIComponent(cloned.flowchart_id)}`);
      } else {
        navigate(`/editor/${encodeURIComponent(cloned.flowchart_id)}`);
      }
    } catch (err: any) {
      setCloneError(err?.message || "Could not make a copy. Please try again.");
    } finally {
      setCloning(false);
    }
  };

  return (
    <div style={{ maxWidth: "1100px", margin: "0 auto" }}>
    <BackToOriginal slug={data.cloned_from_slug} />
    {data.deck?.public_slug && (
      <p style={{ margin: "0 0 12px" }}>
        <Link className="btn btn--outline" to={`/d/${encodeURIComponent(data.deck.public_slug)}`}>
          Back to the deck: {data.deck.title}
        </Link>
        <span className="sr-only"> (this figure is on slide {data.deck.page})</span>
      </p>
    )}
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
      <div>
        <h1 style={{ marginBottom: 6 }}>{data.title}</h1>
        {publishedLabel && (
          <div style={{ fontSize: 13, opacity: 0.75 }}>
            Published: {publishedLabel}
          </div>
        )}
        {data.cloned_from_slug && (
          <div style={{ fontSize: 13, marginTop: 4 }}>
            Copied from{" "}
            <Link to={`/p/${encodeURIComponent(data.cloned_from_slug)}`} style={{ textDecoration: "underline" }}>
              original figure
            </Link>
          </div>
        )}
      </div>

      {!authLoading && (
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>
          {user ? (
            <button
              type="button"
              className="btn btn--outline"
              onClick={handleClone}
              disabled={cloning}
            >
              {cloning ? "Making a copy…" : "Make a copy to edit"}
            </button>
          ) : (
            <Link
              className="btn btn--outline"
              to={`/login?next=${encodeURIComponent(location.pathname)}`}
            >
              Sign in to make a copy
            </Link>
          )}
          {cloneError && (
            <p role="alert" style={{ margin: 0, fontSize: 13, color: "#991b1b" }}>
              {cloneError}
            </p>
          )}
        </div>
      )}
    </div>

      <RepresentationBrowser
        data={data.json_data}
        diagramType={data.flowchart_type}
        summary={data.summary}
        shortAlt={data.short_alt}
        title={data.title}
        imageDataUrl={imageDataUrl}
        shareUrl={`${window.location.origin}${window.location.pathname}`}
        copyLinkUrl={`${window.location.origin}${window.location.pathname}`}
        developersPath={`${window.location.pathname.replace(/\/$/, "")}/json`}
        loadNotes={public_slug ? () => loadFigureNotes(public_slug, !!user) : undefined}
        initialView={new URLSearchParams(window.location.search).get("view")}
        onViewChange={(next) => {
          const url = new URL(window.location.href);
          url.searchParams.set("view", next);
          window.history.replaceState({}, "", url.toString());
        }}
      />

      {data.cloned_from_slug && (
        <CompareWithOriginal
          clonedFromSlug={data.cloned_from_slug}
          current={{
            type: data.flowchart_type,
            title: data.title,
            shortAlt: data.short_alt,
            summary: data.summary,
            data: data.json_data,
          }}
        />
      )}

      {public_slug && (
        <DiagramQaPanel publicSlug={public_slug} diagramType={data.flowchart_type} />
      )}

      {public_slug && (
        <StudentNotesPanel
          publicSlug={public_slug}
          title={data.title}
          diagramType={data.flowchart_type}
          data={data.json_data}
        />
      )}

    </div>
  );
};

export default PublicFlowchart;
