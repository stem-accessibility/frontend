/** A tiny decorative drawing of a chart's values (bars for few, a line for many), for cards with no kept picture. */
export default function ChartSketch({ values, bars }: { values: number[]; bars?: boolean }) {
  const W = 200;
  const H = 120;
  const pad = 10;
  const min = Math.min(0, ...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const y = (v: number) => H - pad - ((v - min) / span) * (H - 2 * pad);
  const n = values.length;
  const step = (W - 2 * pad) / Math.max(1, n - (bars ? 0 : 1));
  const stroke = { stroke: "currentColor", fill: "none", strokeWidth: 3, strokeLinejoin: "round" as const };
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="thumbnail__sketch" role="presentation" aria-hidden="true" focusable="false">
      <line x1={pad} y1={y(0)} x2={W - pad} y2={y(0)} {...stroke} strokeWidth={1} opacity={0.4} />
      {bars ? (
        values.map((v, i) => (
          <rect
            key={i}
            x={pad + i * step + step * 0.15}
            width={step * 0.7}
            y={Math.min(y(v), y(0))}
            height={Math.abs(y(v) - y(0)) || 1}
            fill="currentColor"
            opacity={0.7}
          />
        ))
      ) : (
        <polyline points={values.map((v, i) => `${pad + i * step},${y(v)}`).join(" ")} {...stroke} />
      )}
    </svg>
  );
}
