import { percentageFor, formatDuration, type ScoreRecord } from "@shared/quiz";
import { Award, BookOpen, Brain, CalendarCheck, ClipboardCheck, Compass, Footprints, Repeat, Sun, type LucideIcon } from "lucide-react";
import { ACHIEVEMENTS } from "@/lib/achievements";
import { accuracyByCategory, accuracyByDifficulty, averageSecondsPerQuestion, personalBests, totalQuestionsAnswered, type AccuracyRow } from "@/lib/history";
import { CONFIDENCE_LABELS, type ConfidenceLog } from "@/lib/localStudy";
import type { Confidence } from "@shared/quiz";

/** Line icons for the badges (the stored badge data keeps its emoji, the interface draws these instead). */
const BADGE_ICONS: Record<string, LucideIcon> = {
  "first-series": Footprints,
  perfect: Award,
  "streak-3": Repeat,
  "streak-5": CalendarCheck,
  "all-categories": Compass,
  "fifty-questions": Brain,
  daily: Sun,
  exam: ClipboardCheck,
  "ten-series": BookOpen,
};

function Bars({ rows, label, empty }: { rows: Array<AccuracyRow & { name: string }>; label: string; empty: string }) {
  if (!rows.length) return <p className="stats-empty">{empty}</p>;
  return (
    <ul className="stat-bars" aria-label={label}>
      {rows.map((row) => (
        <li key={row.key}>
          <span className="stat-name">{row.name}</span>
          <span className="stat-meter" aria-hidden="true"><i style={{ width: `${row.percent}%` }} className={row.percent >= 80 ? "good" : row.percent >= 60 ? "mid" : "low"} /></span>
          <span className="stat-value"><strong>{row.percent} %</strong><small>{row.correct}/{row.total}</small></span>
        </li>
      ))}
    </ul>
  );
}

export default function StatsPanel({ records, categoryName, confidence, streak, bestStreak, earned }: { records: ScoreRecord[]; categoryName: (id: string) => string; confidence: ConfidenceLog; streak: number; bestStreak: number; earned: Set<string> }) {
  const byCategory = accuracyByCategory(records).map((row) => ({ ...row, name: categoryName(row.key) }));
  const byDifficulty = accuracyByDifficulty(records).map((row) => ({ ...row, name: row.key === "unknown" ? "Non précisé (anciennes séries)" : row.key }));
  const answered = totalQuestionsAnswered(records);
  const correct = records.reduce((sum, record) => sum + record.score, 0);
  const bests = personalBests(records).filter((record) => record.difficulty);
  const calibration = (Object.keys(CONFIDENCE_LABELS) as Confidence[]).map((key) => ({ key, name: CONFIDENCE_LABELS[key], correct: confidence[key].correct, total: confidence[key].total, percent: percentageFor(confidence[key].correct, confidence[key].total) })).filter((row) => row.total > 0);
  const luckyGuesses = confidence.guess.total >= 3 && percentageFor(confidence.guess.correct, confidence.guess.total) >= 50;

  return (
    <div className="stats-panel">
      <div className="stat-tiles">
        <div className="panel"><strong>{records.length}</strong><span>séries</span></div>
        <div className="panel"><strong>{answered}</strong><span>réponses</span></div>
        <div className="panel"><strong>{percentageFor(correct, answered)} %</strong><span>précision globale</span></div>
        <div className="panel"><strong>{averageSecondsPerQuestion(records).toLocaleString("fr-CA")} s</strong><span>par question</span></div>
        <div className="panel"><strong>{streak} j</strong><span>série actuelle · record {bestStreak} j</span></div>
      </div>
      <div className="stats-grid">
        <section className="panel stats-card"><h3>Précision par catégorie</h3><Bars rows={byCategory} label="Précision par catégorie" empty="Terminez une série pour voir vos points forts." /></section>
        <section className="panel stats-card"><h3>Précision par niveau</h3><Bars rows={byDifficulty} label="Précision par niveau" empty="Aucune donnée pour l’instant." /></section>
        <section className="panel stats-card">
          <h3>Calibration de la confiance</h3>
          <Bars rows={calibration} label="Précision selon votre confiance" empty="Activez « Demander ma confiance » dans les réglages pour voir si vos « sûr » sont vraiment sûrs." />
          {luckyGuesses && <p className="stats-note">Plus de la moitié de vos « devinés » sont justes : revoyez-les, ce sont des points fragiles.</p>}
        </section>
        <section className="panel stats-card">
          <h3>Records par catégorie et niveau</h3>
          {bests.length ? (
            <table className="best-table">
              <thead><tr><th scope="col">Catégorie</th><th scope="col">Niveau</th><th scope="col">Record</th></tr></thead>
              <tbody>{bests.map((record) => <tr key={`${record.categoryId}-${record.difficulty}`}><td>{categoryName(record.categoryId)}</td><td>{record.difficulty}</td><td>{percentageFor(record.score, record.total)} % <small>({record.score}/{record.total} · {formatDuration(record.durationSeconds)})</small></td></tr>)}</tbody>
            </table>
          ) : <p className="stats-empty">Vos records apparaîtront après vos prochaines séries.</p>}
        </section>
      </div>
      <section className="panel stats-card">
        <h3>Badges <small>{earned.size} / {ACHIEVEMENTS.length}</small></h3>
        <ul className="badge-grid">
          {ACHIEVEMENTS.map((achievement) => {
            const has = earned.has(achievement.id);
            const Icon = BADGE_ICONS[achievement.id] ?? Award;
            return <li key={achievement.id} className={has ? "badge-on" : "badge-off"}><span className="badge-icon" aria-hidden="true"><Icon size={18} strokeWidth={1.6} /></span><strong>{achievement.title}</strong><small>{achievement.description}</small><em className="sr-only">{has ? "obtenu" : "pas encore obtenu"}</em></li>;
          })}
        </ul>
      </section>
    </div>
  );
}
