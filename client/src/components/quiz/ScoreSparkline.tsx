import { motion, useReducedMotion } from "framer-motion";

/** Inline SVG trend line of recent accuracy percentages (oldest → newest). */
export default function ScoreSparkline({ values, label }: { values: number[]; label: string }) {
  const reduceMotion = useReducedMotion();
  const width = 320;
  const height = 96;
  const pad = 8;
  if (values.length === 0) return null;
  const series = values.length === 1 ? [values[0], values[0]] : values;
  const step = (width - pad * 2) / (series.length - 1);
  const y = (value: number) => pad + (1 - Math.max(0, Math.min(100, value)) / 100) * (height - pad * 2);
  const points = series.map((value, index) => [pad + index * step, y(value)] as const);
  const line = points.map(([px, py], index) => `${index ? "L" : "M"}${px.toFixed(1)} ${py.toFixed(1)}`).join(" ");
  const area = `${line} L${points[points.length - 1][0].toFixed(1)} ${height - pad} L${pad} ${height - pad} Z`;
  const last = points[points.length - 1];

  return (
    <svg className="sparkline" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}>
      {[25, 50, 75].map((mark) => <line key={mark} className="spark-grid" x1={pad} x2={width - pad} y1={y(mark)} y2={y(mark)} strokeDasharray="2 5" />)}
      <path className="spark-area" d={area} />
      <motion.path className="spark-line" d={line} fill="none" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" initial={reduceMotion ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.1, ease: "easeOut" }} />
      <circle className="spark-dot" cx={last[0]} cy={last[1]} r="3.5" />
    </svg>
  );
}
