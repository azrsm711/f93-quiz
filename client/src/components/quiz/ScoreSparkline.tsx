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
      <defs>
        <linearGradient id="spark-stroke" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0%" stopColor="#42e8ff" />
          <stop offset="100%" stopColor="#ff7cd9" />
        </linearGradient>
        <linearGradient id="spark-fill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="#7d6bff" stopOpacity=".35" />
          <stop offset="100%" stopColor="#7d6bff" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[25, 50, 75].map((mark) => <line key={mark} x1={pad} x2={width - pad} y1={y(mark)} y2={y(mark)} stroke="rgba(201,214,255,.1)" strokeDasharray="3 5" />)}
      <path d={area} fill="url(#spark-fill)" />
      <motion.path d={line} fill="none" stroke="url(#spark-stroke)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" initial={reduceMotion ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.1, ease: "easeOut" }} />
      <circle cx={last[0]} cy={last[1]} r="4" fill="#ff7cd9" />
    </svg>
  );
}
