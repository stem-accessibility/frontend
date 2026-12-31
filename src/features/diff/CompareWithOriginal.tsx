import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { publicFetch } from "../../lib/api";
import type { FlowchartData } from "../../types/types";
import { computeStructuralDiff, type DiffSnapshot } from "./structuralDiff";

type Props = {
  clonedFromSlug: string;
  current: DiffSnapshot;
};

type PublicOriginal = {
  title?: string | null;
  short_alt?: string | null;
  summary?: string | null;
  flowchart_type?: string | null;
  json_data: FlowchartData;
};

/** Collapsible structural comparison between a cloned figure and the published original. */
const CompareWithOriginal: React.FC<Props> = ({ clonedFromSlug, current }) => {
  const [open, setOpen] = useState(false);
  const [original, setOriginal] = useState<PublicOriginal | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const loadOriginal = async () => {
    if (original || loading) return;
    setLoading(true);
    setError("");
    try {
      const res = await publicFetch<PublicOriginal>(`/p/${encodeURIComponent(clonedFromSlug)}`);
      setOriginal(res);
    } catch {
      setError("Could not load the original figure (it may have been removed or made private).");
    } finally {
      setLoading(false);
    }
  };

  const diff = useMemo(() => {
    if (!original) return null;
    return computeStructuralDiff(
      {
        type: original.flowchart_type,
        title: original.title,
        shortAlt: original.short_alt,
        summary: original.summary,
        data: original.json_data,
      },
      current
    );
  }, [original, current]);

  return (
    <details
      style={{ marginTop: 16, textAlign: "left" }}
      open={open}
      onToggle={(e) => {
        const isOpen = (e.currentTarget as HTMLDetailsElement).open;
        setOpen(isOpen);
        if (isOpen) void loadOriginal();
      }}
    >
      <summary>Compare with original</summary>
      <div style={{ marginTop: 10 }}>
        <p style={{ margin: "0 0 8px", fontSize: 14 }}>
          Original:{" "}
          <Link to={`/p/${encodeURIComponent(clonedFromSlug)}`} style={{ textDecoration: "underline" }}>
            {original?.title || "Open original figure"}
          </Link>
        </p>

        {loading && <p role="status">Loading original figure to compare…</p>}
        {error && (
          <p role="alert" style={{ color: "#991b1b" }}>
            {error}
          </p>
        )}

        {diff && (
          <>
            <p role="status" style={{ fontWeight: 600 }}>
              {diff.totalChanges === 0
                ? "No differences found from the original."
                : `${diff.totalChanges} ${diff.totalChanges === 1 ? "difference" : "differences"} from the original.`}
            </p>
            {diff.sections.map((section) => (
              <div key={section.heading} style={{ marginTop: 10 }}>
                <h3 style={{ fontSize: "1rem", margin: "0 0 4px" }}>{section.heading}</h3>
                <ul style={{ margin: 0, paddingLeft: 20 }}>
                  {section.items.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            ))}
          </>
        )}
      </div>
    </details>
  );
};

export default CompareWithOriginal;
