export type Difficulty = "Easy" | "Medium" | "Hard";

export type QuizCategory = {
  id: string;
  name: string;
  topic: string;
  description: string;
  icon: "heart" | "activity" | "brain" | "shield" | "stethoscope" | "layers";
  accent: "cyan" | "violet" | "fuchsia" | "amber" | "emerald";
  questionCount: number;
  /** Optional « Ce qu’il faut savoir » reminders shown before a series (content to come from the course notes). */
  intro?: string[];
};

export type QuizQuestion = {
  id: string;
  categoryId: string;
  difficulty: Difficulty;
  prompt: string;
  options: Array<{ id: string; label: string }>;
  correctOption: string;
  explanation: string;
  /** Optional course reference (chapter/page) shown under the explanation. */
  source?: string;
};

export type ScoreRecord = {
  id: string;
  playerName: string;
  /** A category id, or "all" for a mixed series. */
  categoryId: string;
  score: number;
  total: number;
  durationSeconds: number;
  createdAt: number;
  /** Added later: older stored records may not have these fields. */
  difficulty?: Difficulty;
  mode?: QuizMode;
  breakdown?: CategoryBreakdown;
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

// ---------------------------------------------------------------------------
// Session engine: seeded shuffles, real counts, mixed / daily / exam series.
// ---------------------------------------------------------------------------

export const ALL_CATEGORIES = "all";
export const DIFFICULTIES: Difficulty[] = ["Easy", "Medium", "Hard"];

export type QuizMode = "standard" | "mixed" | "daily" | "exam" | "retry" | "mistakes" | "bookmarks" | "leitner";

/** FNV-1a 32-bit hash: stable seeds from strings (dates, session ids). */
export function hashString(input: string) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Small deterministic PRNG (mulberry32). Same seed, same sequence on every device. */
export function seededRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function seededShuffle<T>(items: readonly T[], seed: number): T[] {
  const random = seededRandom(seed);
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [copy[index], copy[swap]] = [copy[swap], copy[index]];
  }
  return copy;
}

/** Shuffles the answer order of one question. Option ids (and so the correct answer) never change. */
export function shuffleQuestionOptions(question: QuizQuestion, seed: number): QuizQuestion {
  return { ...question, options: seededShuffle(question.options, hashString(`${seed}:${question.id}`)) };
}

/** Display letter for the answer at a given position (A, B, C…), independent of the option id. */
export function letterFor(index: number) {
  return String.fromCharCode(65 + index);
}

export type CategoryCount = { total: number; byDifficulty: Record<Difficulty, number> };

export function countQuestionsByCategory(questions: QuizQuestion[]) {
  const counts: Record<string, CategoryCount> = {};
  for (const question of questions) {
    const entry = counts[question.categoryId] ?? (counts[question.categoryId] = { total: 0, byDifficulty: { Easy: 0, Medium: 0, Hard: 0 } });
    entry.total += 1;
    if (question.difficulty in entry.byDifficulty) entry.byDifficulty[question.difficulty] += 1;
  }
  return counts;
}

/** Replaces the stored `questionCount` with the number of questions really in the loaded bank. */
export function withRealCounts(categories: QuizCategory[], questions: QuizQuestion[]) {
  const counts = countQuestionsByCategory(questions);
  return categories.map((category) => ({ ...category, questionCount: counts[category.id]?.total ?? 0 }));
}

export function questionCountLabel(count: number) {
  return count === 0 ? "Aucune question" : `${count} question${count > 1 ? "s" : ""}`;
}

export type SessionOptions = {
  categoryId: string;
  difficulty: Difficulty;
  /** Number of questions, or "all" for every matching question. */
  count: number | "all";
  shuffleQuestions: boolean;
  shuffleAnswers: boolean;
  seed: number;
};

function uniqueById(questions: QuizQuestion[]) {
  const seen = new Set<string>();
  return questions.filter((question) => (seen.has(question.id) ? false : (seen.add(question.id), true)));
}

/**
 * Builds a series. A category series only uses that category's questions (matching difficulty first),
 * so the card count is honest. "all" mixes every category. With shuffling, the same seed always gives
 * the same order, so « Revoir la série » shows exactly what was played.
 */
export function buildSession(questions: QuizQuestion[], options: SessionOptions) {
  const pool = options.categoryId === ALL_CATEGORIES ? questions : questions.filter((question) => question.categoryId === options.categoryId);
  const matching = pool.filter((question) => question.difficulty === options.difficulty);
  const others = pool.filter((question) => question.difficulty !== options.difficulty);
  const ordered = options.shuffleQuestions
    ? [...seededShuffle(matching, options.seed), ...seededShuffle(others, options.seed + 1)]
    : [...matching, ...others];
  const limit = options.count === "all" ? ordered.length : Math.max(1, options.count);
  let picked = uniqueById(ordered).slice(0, limit);
  if (options.shuffleQuestions) picked = seededShuffle(picked, options.seed + 2);
  return options.shuffleAnswers ? picked.map((question) => shuffleQuestionOptions(question, options.seed)) : picked;
}

/** Builds a series from a fixed list of ids (mistakes, bookmarks, spaced repetition), keeping only known questions. */
export function sessionFromIds(questions: QuizQuestion[], ids: string[], options: { seed: number; shuffleQuestions: boolean; shuffleAnswers: boolean; limit?: number }) {
  const byId = new Map(questions.map((question) => [question.id, question]));
  let picked = uniqueById(ids.map((id) => byId.get(id)).filter((question): question is QuizQuestion => Boolean(question)));
  if (options.shuffleQuestions) picked = seededShuffle(picked, options.seed);
  if (options.limit) picked = picked.slice(0, options.limit);
  return options.shuffleAnswers ? picked.map((question) => shuffleQuestionOptions(question, options.seed)) : picked;
}

/** Local calendar date as YYYY-MM-DD (the device's own day, not UTC). */
export function localDateKey(date: Date = new Date()) {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export const DAILY_CHALLENGE_SIZE = 5;

export function dailySeed(dateKey: string) {
  return hashString(`f93-defi-${dateKey}`);
}

/** « Défi du jour »: the same questions, in the same order, for everyone on the same date. */
export function dailyChallenge(questions: QuizQuestion[], dateKey: string, size = DAILY_CHALLENGE_SIZE) {
  const seed = dailySeed(dateKey);
  const sorted = [...questions].sort((a, b) => a.id.localeCompare(b.id));
  return seededShuffle(sorted, seed).slice(0, size).map((question) => shuffleQuestionOptions(question, seed));
}

export const EXAM_MAX_QUESTIONS = 40;
export const EXAM_SECONDS_PER_QUESTION = 60;

/** Exam simulation: every category mixed, no feedback until the end, one total timer. */
export function examSession(questions: QuizQuestion[], seed: number, maxQuestions = EXAM_MAX_QUESTIONS) {
  const picked = seededShuffle(questions, seed).slice(0, maxQuestions).map((question) => shuffleQuestionOptions(question, seed));
  return { questions: picked, totalSeconds: picked.length * EXAM_SECONDS_PER_QUESTION };
}

/** Two wrong answers to hide for the 50/50 hint (deterministic per question and seed). */
export function fiftyFifty(question: QuizQuestion, seed: number) {
  const wrong = question.options.filter((option) => option.id !== question.correctOption).map((option) => option.id);
  // Always leave at least one wrong answer next to the right one.
  const hide = Math.min(2, wrong.length - 1);
  if (hide <= 0) return [];
  return seededShuffle(wrong, hashString(`5050:${seed}:${question.id}`)).slice(0, hide);
}

export type AnswerRecord = { questionId: string; selected: string; categoryId?: string; confidence?: Confidence; seconds?: number };
export type Confidence = "sure" | "unsure" | "guess";

export type CategoryBreakdown = Record<string, { correct: number; total: number }>;

/** Per-category result of a series (used for mixed mode and per-category statistics). */
export function breakdownByCategory(questions: QuizQuestion[], answers: AnswerRecord[]): CategoryBreakdown {
  const result: CategoryBreakdown = {};
  for (const question of questions) {
    const answer = answers.find((item) => item.questionId === question.id);
    if (!answer) continue;
    const entry = result[question.categoryId] ?? (result[question.categoryId] = { correct: 0, total: 0 });
    entry.total += 1;
    if (answer.selected === question.correctOption) entry.correct += 1;
  }
  return result;
}

export function scoreAnswers(questions: QuizQuestion[], answers: AnswerRecord[]) {
  return questions.reduce((sum, question) => sum + (answers.find((item) => item.questionId === question.id)?.selected === question.correctOption ? 1 : 0), 0);
}

// ---------------------------------------------------------------------------
// Question pack validation (imported JSON packs, cached Supabase banks).
// ---------------------------------------------------------------------------

export type PackValidation = { questions: QuizQuestion[]; categories: QuizCategory[]; errors: string[] };

const ICONS: QuizCategory["icon"][] = ["heart", "activity", "brain", "shield", "stethoscope"];
const ACCENTS: QuizCategory["accent"][] = ["cyan", "violet", "fuchsia", "amber", "emerald"];
const MAX_TEXT = 1200;

const isText = (value: unknown, max = MAX_TEXT): value is string => typeof value === "string" && value.trim().length > 0 && value.length <= max;

/** Checks one unknown value against the `QuizQuestion` shape. Returns the cleaned question or the reason it was refused. */
export function validateQuestion(value: unknown): { question?: QuizQuestion; error?: string } {
  if (!value || typeof value !== "object") return { error: "n’est pas un objet" };
  const raw = value as Record<string, unknown>;
  if (!isText(raw.id, 80)) return { error: "« id » manquant" };
  if (!isText(raw.categoryId, 60)) return { error: `« categoryId » manquant (${String(raw.id)})` };
  if (raw.difficulty !== "Easy" && raw.difficulty !== "Medium" && raw.difficulty !== "Hard") return { error: `« difficulty » doit être Easy, Medium ou Hard (${raw.id})` };
  if (!isText(raw.prompt)) return { error: `« prompt » manquant (${raw.id})` };
  if (!isText(raw.explanation)) return { error: `« explanation » manquante (${raw.id})` };
  if (!Array.isArray(raw.options) || raw.options.length < 2 || raw.options.length > 6) return { error: `il faut de 2 à 6 « options » (${raw.id})` };
  const options: QuizQuestion["options"] = [];
  for (const option of raw.options) {
    const item = option as Record<string, unknown> | null;
    if (!item || !isText(item.id, 10) || !isText(item.label, 400)) return { error: `option invalide (${raw.id})` };
    if (options.some((existing) => existing.id === item.id)) return { error: `identifiant d’option en double (${raw.id})` };
    options.push({ id: (item.id as string).trim(), label: (item.label as string).trim() });
  }
  if (!isText(raw.correctOption, 10) || !options.some((option) => option.id === raw.correctOption)) return { error: `« correctOption » ne correspond à aucune option (${raw.id})` };
  return {
    question: {
      id: raw.id.trim(),
      categoryId: raw.categoryId.trim(),
      difficulty: raw.difficulty,
      prompt: raw.prompt.trim(),
      options,
      correctOption: raw.correctOption.trim(),
      explanation: raw.explanation.trim(),
      ...(isText(raw.source, 200) ? { source: raw.source.trim() } : {}),
    },
  };
}

export function validateCategory(value: unknown): QuizCategory | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  if (!isText(raw.id, 60) || !isText(raw.name, 60)) return null;
  return {
    id: raw.id.trim(),
    name: raw.name.trim(),
    topic: isText(raw.topic, 120) ? raw.topic.trim() : raw.name.trim(),
    description: isText(raw.description, 300) ? raw.description.trim() : "Questions importées.",
    icon: ICONS.includes(raw.icon as QuizCategory["icon"]) ? (raw.icon as QuizCategory["icon"]) : "stethoscope",
    accent: ACCENTS.includes(raw.accent as QuizCategory["accent"]) ? (raw.accent as QuizCategory["accent"]) : "cyan",
    questionCount: 0,
    ...(Array.isArray(raw.intro) ? { intro: raw.intro.filter((line): line is string => isText(line, 300)).slice(0, 6).map((line) => line.trim()) } : {}),
  };
}

/** Accepts `[...questions]` or `{ questions: [...], categories?: [...] }`. Invalid entries are skipped and listed. */
export function validateQuestionPack(data: unknown, maxQuestions = 500): PackValidation {
  const errors: string[] = [];
  const container = Array.isArray(data) ? { questions: data } : (data && typeof data === "object" ? (data as Record<string, unknown>) : null);
  if (!container || !Array.isArray(container.questions)) return { questions: [], categories: [], errors: ["Le fichier doit contenir une liste « questions »."] };
  const questions: QuizQuestion[] = [];
  container.questions.slice(0, maxQuestions).forEach((item, index) => {
    const result = validateQuestion(item);
    if (result.question) {
      if (questions.some((question) => question.id === result.question!.id)) errors.push(`Question ${index + 1} : identifiant en double (${result.question.id})`);
      else questions.push(result.question);
    } else errors.push(`Question ${index + 1} : ${result.error}`);
  });
  if (container.questions.length > maxQuestions) errors.push(`Seules les ${maxQuestions} premières questions sont lues.`);
  const categories = Array.isArray(container.categories) ? container.categories.map(validateCategory).filter((category): category is QuizCategory => Boolean(category)) : [];
  return { questions, categories, errors };
}
