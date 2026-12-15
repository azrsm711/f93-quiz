import { formatDuration, percentageFor, type ScoreRecord } from "@shared/quiz";
import { motion, useReducedMotion } from "framer-motion";
import { Crown } from "lucide-react";
import { AnimatedCounter } from "./motion";

const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("") || "?";

const PLACES = [
  { rank: 2, className: "podium-silver", height: 118 },
  { rank: 1, className: "podium-gold", height: 164 },
  { rank: 3, className: "podium-bronze", height: 92 },
];

/** CSS-3D podium for the top three scores. Purely visual: the ranked list below stays the accessible source. */
export default function Podium({ records, categoryName }: { records: ScoreRecord[]; categoryName: (id: string) => string }) {
  const reduceMotion = useReducedMotion();
  if (records.length === 0) return null;
  return (
    <div className="podium-stage" aria-hidden="true">
      <div className="podium-floor" />
      <div className="podium-row">
        {PLACES.map((place, order) => {
          const record = records[place.rank - 1];
          if (!record) return <div key={place.rank} className="podium-slot podium-empty" />;
          const percent = percentageFor(record.score, record.total);
          return (
            <div key={place.rank} className={`podium-slot ${place.className}`}>
              <motion.div className="podium-player" initial={reduceMotion ? false : { opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.45 + order * 0.12, type: "spring", stiffness: 200, damping: 20 }}>
                {place.rank === 1 && <Crown className="podium-crown" size={26} />}
                <span className="podium-avatar">{initials(record.playerName)}</span>
                <strong>{record.playerName}</strong>
                <small>{categoryName(record.categoryId)} · {formatDuration(record.durationSeconds)}</small>
              </motion.div>
              <motion.div className="podium-block" style={{ height: place.height }} initial={reduceMotion ? false : { scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ delay: 0.1 + order * 0.12, type: "spring", stiffness: 120, damping: 18 }}>
                <span className="podium-top" />
                <span className="podium-front">
                  <em>{place.rank}</em>
                  <b><AnimatedCounter value={percent} suffix=" %" /></b>
                </span>
              </motion.div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
