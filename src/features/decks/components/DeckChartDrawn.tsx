// A chart drawn from the data that was read from a picture, to hold up against the original picture.
import { lazy, Suspense, useMemo } from "react";
import { chartOf } from "../../charts/ChartRowView";
import { buildChartView } from "../../charts/services/chartView";
import { getChartTypeForPreset } from "../../charts/sonification/sonificationPresets";

const VisualChart = lazy(() => import("../../charts/components/VisualChart"));

export default function DeckChartDrawn({ data }: { data: unknown }) {
  const chart = useMemo(() => chartOf(data), [data]);
  const built = useMemo(() => (chart ? buildChartView(chart.dataset, chart.config) : null), [chart]);
  if (!chart || !built || !chart.config.valueColumn) {
    return <p className="deck-hint">This chart can't be drawn from what was read. Check the table.</p>;
  }
  return (
    <Suspense fallback={<p className="deck-hint">Drawing the chart…</p>}>
      <VisualChart
        rows={built.chartRows}
        xField={built.categoryField || "__index"}
        yField={chart.config.valueColumn}
        chartType={getChartTypeForPreset(chart.config.preset)}
        title={built.title}
        xLabel={built.xLabel}
        yLabel={built.yLabel}
      />
    </Suspense>
  );
}
