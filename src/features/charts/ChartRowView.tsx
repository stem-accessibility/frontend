// One view of a saved chart (a STEM image whose type is "chart"): its data table, the drawn chart,
// the navigable outline, or the sound. The data is `{ dataset, config, spec? }`, as the server
// keeps it. Loaded on demand by RepresentationBrowser, so the chart libraries stay out of every
// other page.
import React, { Suspense, useEffect, useId, useMemo, useState } from "react";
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

/** The columns that can be drawn as the chart's values: numbers, and not the one that labels the bars or the x axis. */
export function seriesOf(chart: SavedChart): string[] {
  const label = chart.config.categoryColumn || chart.config.timeColumn || null;
  return chart.dataset.columns.filter((c) => {
    if (c === label) return false;
    const values = chart.dataset.rows.map((row) => row[c]).filter((v) => v !== null && v !== undefined && v !== "");
    return values.length > 0 && values.every((v) => typeof v === "number" || (typeof v === "string" && v.trim() !== "" && !Number.isNaN(Number(v))));
  });
}

/** Which series is shown. Charts with more than one (several lines, or bars side by side) let the reader switch. */
export function useSeries(chart: SavedChart | null) {
  const [picked, setPicked] = useState<string | null>(null);
  const options = useMemo(() => (chart ? seriesOf(chart) : []), [chart]);
  const original = chart?.config.valueColumn ?? null;
  const current = picked && options.includes(picked) ? picked : original;
  const config = useMemo(
    () =>
      chart && current && current !== original
        ? { ...chart.config, valueColumn: current, yLabel: current }
        : chart?.config ?? null,
    [chart, current, original]
  );
  return { options, current, setPicked, config, switched: !!current && current !== original };
}

export function SeriesPicker({ options, current, onPick }: { options: string[]; current: string | null; onPick: (c: string) => void }) {
  const id = useId();
  if (options.length < 2) return null;
  return (
    <div className="chart-series">
      <label htmlFor={id}>Series to show</label>{" "}
      <select id={id} value={current ?? ""} onChange={(e) => onPick(e.target.value)}>
        {options.map((c) => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
      </select>
    </div>
  );
}

type Props = { data: unknown; view: ChartRowViewId; title?: string | null };

const ChartRowView: React.FC<Props> = ({ data, view, title }) => {
  const chart = useMemo(() => chartOf(data), [data]);
  const series = useSeries(chart);
  const built = useMemo(() => (chart && series.config ? buildChartView(chart.dataset, series.config) : null), [chart, series.config]);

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

  const { dataset } = chart;
  const config = series.config ?? chart.config;
  const picker = <SeriesPicker options={series.options} current={series.current} onPick={series.setPicked} />;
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
        {picker}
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
    // The author's own specification draws the series they chose, so another series uses the outline built from the columns.
    const spec = series.switched ? built.olliSpec : (specOlli ?? built.olliSpec);
    return (
      <section aria-labelledby="chart-row-nav-heading">
        <h2 id="chart-row-nav-heading">Navigable chart</h2>
        {picker}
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
      {picker}
      <SonificationPlayer dataset={dataset} config={config} disabled={!config.valueColumn} />
    </section>
  );
};

export default ChartRowView;
