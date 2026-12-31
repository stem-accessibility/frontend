// What the diagram editor shows for a saved chart or described image. Their data has its own shape,
// so the node-and-arrow editor can't open them; this shows every view the viewer can, and says
// where to go to change them.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { apiFetch } from "../../lib/api";
import DescribedEdit from "./DescribedEdit";
import RepresentationBrowser from "../access-reps/RepresentationBrowser";
import { diagramTypeLabel, type DiagramType } from "../../imageTypes/diagramTypes";
import type { FlowchartData } from "../../types/types";

export type FixedShapeRecord = {
  flowchart_id: string;
  json_data: FlowchartData;
  summary: string;
  short_alt?: string | null;
  title?: string | null;
  has_image?: boolean;
  is_published?: boolean;
  public_slug?: string | null;
  sharing?: string | null;
  image_public?: boolean;
};

type Props = { record: FixedShapeRecord; type: Extract<DiagramType, "chart" | "described"> };

export default function FixedShapeView({ record, type }: Props) {
  // A described image is edited in place; a chart opens in Visualizations.
  if (type === "described") return <DescribedEdit record={record} />;
  return <ChartView record={record} type={type} />;
}

function ChartView({ record, type }: Props) {
  const label = diagramTypeLabel(type);
  const publicPath = record.is_published && record.public_slug ? `/p/${encodeURIComponent(record.public_slug)}` : null;
  // The picture, when there is one, beside the words so they can be read against it.
  const [pictureUrl, setPictureUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!record.has_image) return;
    let cancelled = false;
    apiFetch<{ image_data_url?: string }>(`/get/${encodeURIComponent(record.flowchart_id)}/image`)
      .then((img) => !cancelled && setPictureUrl(img?.image_data_url ?? null))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [record.flowchart_id, record.has_image]);

  return (
    // Same frame as the other editors, so the page is centred and padded; the app already provides the one <main>.
    <div className="diagram-page">
    <div className="diagram-shell">
    <section className="diagram-main" aria-labelledby="fixed-shape-heading">
      <h1 id="fixed-shape-heading">{record.title || label}</h1>
      <p className="hint">
        {type === "chart"
          ? "This is a chart. Open it in Visualizations to correct its data or settings."
          : `This is a ${label.toLowerCase()}. It can't be changed here yet.`}
      </p>
      <p>
        {type === "chart" && (
          <>
            <Link to={`/charts?row=${encodeURIComponent(record.flowchart_id)}`}>Edit chart</Link>
            {" · "}
          </>
        )}
        <Link to="/dashboard">Back to my images</Link>
        {publicPath ? (
          <>
            {" · "}
            <Link to={publicPath}>Open the shared page</Link>
          </>
        ) : null}
      </p>
      <div className={pictureUrl ? "editor-with-picture" : undefined}>
        <RepresentationBrowser
          data={record.json_data}
          diagramType={type}
          summary={record.summary}
          shortAlt={record.short_alt}
          title={record.title}
        />
        {pictureUrl && (
          <figure className="editor-picture">
            <img src={pictureUrl} alt={(record.short_alt ?? "").trim() || "The picture"} />
            <figcaption>Your picture</figcaption>
          </figure>
        )}
      </div>
    </section>
    </div>
    </div>
  );
}
