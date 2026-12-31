// A chart drawn from the data that was read from a picture, to hold up against the original picture.
import { lazy, Suspense, useMemo } from "react";
import { chartOf, SeriesPicker, useSeries } from "../../charts/ChartRowView";
import { buildChartView } from "../../charts/services/chartView";
import { getChartTypeForPreset } from "../../charts/sonification/sonificationPresets";

const VisualChart = lazy(() => import("../../charts/components/VisualChart"));

export default function DeckChartDrawn({ data }: { data: unknown }) {
  const chart = useMemo(() => chartOf(data), [data]);
  const series = useSeries(chart);
  const built = useMemo(() => (chart && series.config ? buildChartView(chart.dataset, series.config) : null), [chart, series.config]);
  if (!chart || !built || !series.current) {
    return <p className="deck-hint">This chart can't be drawn from what was read. Check the table.</p>;
  }
  return (
    <>
      <SeriesPicker options={series.options} current={series.current} onPick={series.setPicked} />
      <Suspense fallback={<p className="deck-hint">Drawing the chart…</p>}>
        <VisualChart
          rows={built.chartRows}
          xField={built.categoryField || "__index"}
          yField={series.current}
          chartType={getChartTypeForPreset(chart.config.preset)}
          title={built.title}
          xLabel={built.xLabel}
          yLabel={built.yLabel}
        />
      </Suspense>
    </>
  );
}
