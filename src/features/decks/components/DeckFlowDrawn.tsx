// A flowchart, tree or linked list drawn from the shapes and links that were read from a picture, to hold up
// against the original picture. It is a drawing only: the words and counts on the card are its text version.
import { lazy, Suspense } from "react";
import type { FlowchartData } from "../../../types/types";

const Viewer = lazy(() => import("../../diagrams/ReactFlowViewer").then((m) => ({ default: m.FlowchartViewer })));

export default function DeckFlowDrawn({ data }: { data: FlowchartData }) {
  return (
    <Suspense fallback={<p className="deck-hint">Drawing it…</p>}>
      <Viewer flowchartData={data} height={420} showMiniMap={false} hiddenFromAssistiveTech />
    </Suspense>
  );
}
