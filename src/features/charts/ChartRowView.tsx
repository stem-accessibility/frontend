// One view of a saved chart (a STEM image whose type is "chart"): its data table, the drawn chart,
// the navigable outline, or the sound. The data is `{ dataset, config, spec? }`, as the server
// keeps it. Loaded on demand by RepresentationBrowser, so the chart libraries stay out of every
// other page.
import React, { Suspense, useEffect, useMemo, useState } from "react";
import type { OlliVisSpec } from "olli";
import type { ParsedDataset, SonificationConfig } from "../../types/types";
import { buildChartView } from "./services/chartView";
import { getChartTypeForPreset } from "./sonification/sonificationPresets";
import VisualChart from "./components/VisualChart";
import ChartDataTable from "./components/ChartDataTable";
import { SonificationPlayer } from "./components/SonificationPlayer";

const OlliView = React.lazy(() => import("./olli/OlliView"));

export type ChartRowViewId = "table" | "visual" | "navigable" | "sound";

type SavedChart = { dataset: ParsedDataset; config: SonificationConfig; spec: Record<string, unknown> | null };

/** The saved chart inside json_data, or null when it is missing or cut short. */
export function chartOf(data: unknown): SavedChart | null {
  const d = data as Partial<SavedChart> | null | undefined;
  if (!d || typeof d !== "object" || !d.dataset || !d.config) return null;
  if (!Array.isArray((d.dataset as ParsedDataset).rows) || !Array.isArray((d.dataset as ParsedDataset).columns)) {
    return null;
  }
  return { dataset: d.dataset, config: d.config, spec: d.spec ?? null };
}

type Props = { data: unknown; view: ChartRowViewId; title?: string | null };

const ChartRowView: React.FC<Props> = ({ data, view, title }) => {
  const chart = useMemo(() => chartOf(data), [data]);
  const built = useMemo(() => (chart ? buildChartView(chart.dataset, chart.config) : null), [chart]);

  // The outline from the author's saved specification, when there is one.
  const [specOlli, setSpecOlli] = useState<OlliVisSpec | null>(null);
  const [specProblem, setSpecProblem] = useState<string | null>(null);
  useEffect(() => {
    setSpecOlli(null);
    setSpecProblem(null);
    if (!chart?.spec || view !== "navigable") return;
    let cancelled = false;
    (async () => {
      const { loadVegaLiteSpec } = await import("./olli/vegaLiteSpec");
      const res = await loadVegaLiteSpec(JSON.stringify(chart.spec), title ?? "Chart", chart.dataset);
      if (cancelled) return;
      if ("error" in res) setSpecProblem(res.error);
      else setSpecOlli(res.olli);
    })().catch(() => !cancelled && setSpecProblem("The saved specification could not be read."));
    return () => {
      cancelled = true;
    };
  }, [chart, view, title]);

  if (!chart || !built) {
    return <p role="status">This chart's data could not be read, so only its description is available.</p>;
  }

  const { dataset, config } = chart;
  const name = built.title || title || dataset.name || "Chart";

  if (view === "table") {
    return (
      <section aria-labelledby="chart-row-table-heading">
        <h2 id="chart-row-table-heading">Data table</h2>
        <ChartDataTable dataset={dataset} caption={`Data for ${name}`} />
      </section>
    );
  }

  if (view === "visual") {
    return (
      <section aria-labelledby="chart-row-visual-heading">
        <h2 id="chart-row-visual-heading">Visual chart</h2>
        {config.valueColumn ? (
          <VisualChart
            rows={built.chartRows}
            xField={built.categoryField || "__index"}
            yField={config.valueColumn}
            chartType={getChartTypeForPreset(config.preset)}
            title={built.title}
            xLabel={built.xLabel}
            yLabel={built.yLabel}
          />
        ) : (
          <p>This chart has no value column saved, so it can't be drawn. Use the data table instead.</p>
        )}
      </section>
    );
  }

  if (view === "navigable") {
    const spec = specOlli ?? built.olliSpec;
    return (
      <section aria-labelledby="chart-row-nav-heading">
        <h2 id="chart-row-nav-heading">Navigable chart</h2>
        {specProblem && (
          <p role="alert">
            The author's specification could not be used ({specProblem}). Showing the chart from the saved
            columns instead.
          </p>
        )}
        {spec ? (
          <>
            <p className="hint">Use the arrow keys to explore. Press ? for all keys.</p>
            <Suspense fallback={<p role="status">Loading navigable chart…</p>}>
              <OlliView spec={spec} label="Navigable chart" />
            </Suspense>
          </>
        ) : (
          <p>This chart has no outline. Use the data table instead.</p>
        )}
      </section>
    );
  }

  return (
    <section aria-label="Sonified version">
      <SonificationPlayer dataset={dataset} config={config} disabled={!config.valueColumn} />
    </section>
  );
};

export default ChartRowView;
