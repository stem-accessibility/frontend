// What the diagram editor shows for a saved chart or described image. Their data has its own shape,
// so the node-and-arrow editor can't open them; this shows every view the viewer can, and says
// where to go to change them.
import { Link } from "react-router-dom";
import RepresentationBrowser from "../access-reps/RepresentationBrowser";
import { diagramTypeLabel, type DiagramType } from "../../imageTypes/diagramTypes";
import type { FlowchartData } from "../../types/types";

export type FixedShapeRecord = {
  flowchart_id: string;
  json_data: FlowchartData;
  summary: string;
  short_alt?: string | null;
  title?: string | null;
  is_published?: boolean;
  public_slug?: string | null;
};

type Props = { record: FixedShapeRecord; type: Extract<DiagramType, "chart" | "described"> };

export default function FixedShapeView({ record, type }: Props) {
  const label = diagramTypeLabel(type);
  const publicPath = record.is_published && record.public_slug ? `/p/${encodeURIComponent(record.public_slug)}` : null;
  return (
    <main className="diagram-page" aria-labelledby="fixed-shape-heading">
      <h1 id="fixed-shape-heading">{record.title || label}</h1>
      <p className="hint">
        This is a {label.toLowerCase()}. It can't be changed here yet.
      </p>
      <p>
        <Link to="/dashboard">Back to my images</Link>
        {publicPath ? (
          <>
            {" · "}
            <Link to={publicPath}>Open the shared page</Link>
          </>
        ) : null}
      </p>
      <RepresentationBrowser
        data={record.json_data}
        diagramType={type}
        summary={record.summary}
        shortAlt={record.short_alt}
        title={record.title}
      />
    </main>
  );
}
