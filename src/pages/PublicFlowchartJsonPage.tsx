import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import FlowchartJsonViewer from "../features/diagrams/views/FlowchartJsonViewer";

type PublicFlowchartResponse = {
  public_slug: string;
  flowchart_id?: string;
  title?: string | null;
  json_data: any;
  summary: string;
  has_image: boolean;
  image_mime?: string | null;
  published_at?: string | null;
};

function safeParseJson(input: unknown): unknown {
  if (input == null) return null;
  if (typeof input === "string") {
    try {
      return JSON.parse(input);
    } catch {
      return input;
    }
  }
  return input;
}

const PublicFlowchartJsonPage: React.FC = () => {
  const { public_slug } = useParams<{ public_slug: string }>();
  const API_URL = import.meta.env.VITE_API_URL;

  const [data, setData] = useState<PublicFlowchartResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!public_slug) return;

    (async () => {
      try {
        setError(null);
        const res = await fetch(`${API_URL}/p/${encodeURIComponent(public_slug)}`);
        if (!res.ok) throw new Error("STEM image not found");
        const payload: PublicFlowchartResponse = await res.json();
        if ((payload as any).error) throw new Error((payload as any).error);
        setData(payload);
      } catch (e: any) {
        console.error(e);
        setError(e?.message || "Failed to load published STEM image JSON");
      }
    })();
  }, [public_slug, API_URL]);

  if (error) return <p role="alert">We couldn’t open the JSON: {error}</p>;
  if (!public_slug || !data) return <p role="status">Loading JSON…</p>;

  const origin = window.location.origin;
  const contentUrl = `${origin}/p/${public_slug}`;

  const jsonValue = safeParseJson(data.json_data);

  return (
    <FlowchartJsonViewer
      title={`JSON of ${data.title || "this STEM image"}`}
      backLabel="Back to the STEM image"
      backTo={`/p/${public_slug}`}
      jsonValue={jsonValue}
      defaultFileBase={fileBase(data.title, public_slug)}
      copyItems={[{ label: "link", value: contentUrl }]}
    />
  );
};

/** A file name from the title, falling back to the address. */
function fileBase(title: string | null | undefined, slug: string) {
  const t = (title ?? "").trim().replace(/[^\w\- ]+/g, "").replace(/\s+/g, "-").toLowerCase();
  return t || slug;
}

export default PublicFlowchartJsonPage;
