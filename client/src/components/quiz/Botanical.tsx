import { motion, useReducedMotion } from "framer-motion";

/** Small sprig used as the brand mark. Colour comes from `currentColor`. */
export function BrandSprig({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 21 C 12 15, 12 9, 12 3" />
      <path d="M12 11 C 8.2 10.4, 6 7.8, 6 4.2 C 9.2 5, 11.4 7.4, 12 11 Z" />
      <path d="M12 16 C 15.8 15.4, 18 12.8, 18 9.2 C 14.8 10, 12.6 12.4, 12 16 Z" />
    </svg>
  );
}

type Leaf = { x: number; y: number; angle: number };

/** Leaves spaced along one side of a circle, from the bottom up to the top. */
function branch(cx: number, cy: number, radius: number, from: number, to: number, count: number): Leaf[] {
  return Array.from({ length: count }, (_, index) => {
    const t = from + ((to - from) * index) / (count - 1);
    const rad = (t * Math.PI) / 180;
    // Leaves lean along the stem, pointing toward the top of the wreath.
    const tangent = t + (to > from ? 90 : -90);
    return { x: cx + radius * Math.cos(rad), y: cy + radius * Math.sin(rad), angle: tangent + (to > from ? -28 : 28) };
  });
}

const SEAL_LEAVES = [...branch(80, 80, 62, 112, 250, 9), ...branch(80, 80, 62, 68, -70, 9)];

/**
 * Result seal: a drawn laurel wreath around the accuracy and the grade label.
 * Replaces the old spinning 3D medal; it simply settles into place (no motion with reduced motion).
 */
export function GradeSeal({ tone, percentage, label }: { tone: string; percentage: number; label: string }) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div className={`grade-seal seal-${tone}`} aria-hidden="true" initial={reduceMotion ? false : { opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}>
      <svg viewBox="0 0 160 160" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
        <circle className="seal-disc" cx="80" cy="80" r="48" stroke="none" />
        <path d="M56.8 137.5 A 62 62 0 0 1 58.8 21.7" strokeWidth="1.4" />
        <path d="M103.2 137.5 A 62 62 0 0 0 101.2 21.7" strokeWidth="1.4" />
        {SEAL_LEAVES.map((leaf, index) => (
          <ellipse key={index} cx={leaf.x.toFixed(1)} cy={leaf.y.toFixed(1)} rx="9" ry="3.6" strokeWidth="1.2" transform={`rotate(${leaf.angle.toFixed(1)} ${leaf.x.toFixed(1)} ${leaf.y.toFixed(1)})`} />
        ))}
        <path d="M72 140 L 80 132 L 88 140" strokeWidth="1.4" />
      </svg>
      <span className="seal-copy">
        <strong>{percentage}%</strong>
        <span>{label}</span>
      </span>
    </motion.div>
  );
}
