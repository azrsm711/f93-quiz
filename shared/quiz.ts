export type Difficulty = "Easy" | "Medium" | "Hard";

export type QuizCategory = {
  id: string;
  name: string;
  topic: string;
  description: string;
  icon: "heart" | "activity" | "brain" | "shield" | "stethoscope";
  accent: "cyan" | "violet" | "fuchsia" | "amber" | "emerald";
  questionCount: number;
};

export type QuizQuestion = {
  id: string;
  categoryId: string;
  difficulty: Difficulty;
  prompt: string;
  options: Array<{ id: string; label: string }>;
  correctOption: string;
  explanation: string;
};

export type ScoreRecord = {
  id: string;
  playerName: string;
  categoryId: string;
  score: number;
  total: number;
  durationSeconds: number;
  createdAt: number;
};

export type Grade = {
  label: string;
  tone: "cyan" | "violet" | "fuchsia" | "amber";
  message: string;
};

export function percentageFor(score: number, total: number) {
  if (total <= 0) return 0;
  return Math.round((score / total) * 100);
}

export function gradeForScore(score: number, total: number): Grade {
  const percentage = percentageFor(score, total);
  if (percentage >= 90) return { label: "Maîtrise", tone: "fuchsia", message: "Un rappel clinique et un raisonnement remarquables." };
  if (percentage >= 80) return { label: "Distinction", tone: "violet", message: "Une performance solide et assurée." };
  if (percentage >= 60) return { label: "En progression", tone: "cyan", message: "Des bases solides à consolider encore." };
  return { label: "À réviser", tone: "amber", message: "Revoyez les notions, puis revenez plus fort." };
}

export function isHighScore(score: number, total: number) {
  return percentageFor(score, total) >= 80;
}

export function formatDuration(totalSeconds: number) {
  const safeSeconds = Math.max(0, Math.round(totalSeconds));
  const minutes = Math.floor(safeSeconds / 60).toString().padStart(2, "0");
  const seconds = (safeSeconds % 60).toString().padStart(2, "0");
  return `${minutes}:${seconds}`;
}

export function tickCountdown(remainingSeconds: number) {
  const remaining = Math.max(0, remainingSeconds);
  if (remaining <= 1) return { remaining: 0, expired: true };
  return { remaining: remaining - 1, expired: false };
}

export function deterministicSessionQuestions(
  questions: QuizQuestion[],
  categoryId: string,
  difficulty: Difficulty,
  count = 5,
) {
  const matching = questions.filter((question) => question.categoryId === categoryId && question.difficulty === difficulty);
  const sameCategory = questions.filter((question) => question.categoryId === categoryId);
  const fallback = questions.filter((question) => question.difficulty === difficulty);
  const ordered = [...matching, ...sameCategory.filter((question) => !matching.includes(question)), ...fallback];
  return ordered.filter((question, index, list) => list.findIndex((candidate) => candidate.id === question.id) === index).slice(0, count);
}
