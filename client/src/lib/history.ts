import { ALL_CATEGORIES, DIFFICULTIES, percentageFor, type CategoryBreakdown, type Difficulty, type QuizMode, type ScoreRecord } from "@shared/quiz";
import { readJson, writeJson } from "./storage";

export const HISTORY_KEY = "f93-quiz-score-history";
const MODES: QuizMode[] = ["standard", "mixed", "daily", "exam", "retry", "mistakes", "bookmarks", "leitner"];

/** Keeps every valid stored record (old ones without difficulty/mode included) and drops broken entries. */
export function sanitizeRecord(value: unknown): ScoreRecord | null {
  if (!value || typeof value !== "object") return null;
  const raw = value as Record<string, unknown>;
  const num = (key: string) => (typeof raw[key] === "number" && Number.isFinite(raw[key]) ? (raw[key] as number) : NaN);
  if (typeof raw.id !== "string" || !raw.id || typeof raw.playerName !== "string" || typeof raw.categoryId !== "string") return null;
  const score = num("score");
  const total = num("total");
  const durationSeconds = num("durationSeconds");
  const createdAt = num("createdAt");
  if ([score, total, durationSeconds, createdAt].some(Number.isNaN) || total <= 0 || score < 0 || score > total) return null;
  const record: ScoreRecord = { id: raw.id, playerName: raw.playerName.slice(0, 40), categoryId: raw.categoryId, score, total, durationSeconds: Math.max(0, durationSeconds), createdAt };
  if (DIFFICULTIES.includes(raw.difficulty as Difficulty)) record.difficulty = raw.difficulty as Difficulty;
  if (MODES.includes(raw.mode as QuizMode)) record.mode = raw.mode as QuizMode;
  if (raw.breakdown && typeof raw.breakdown === "object") {
    const breakdown: CategoryBreakdown = {};
    for (const [key, entry] of Object.entries(raw.breakdown as Record<string, unknown>)) {
      const item = entry as { correct?: unknown; total?: unknown } | null;
      if (item && typeof item.correct === "number" && typeof item.total === "number" && item.total > 0 && item.correct >= 0 && item.correct <= item.total) breakdown[key] = { correct: item.correct, total: item.total };
    }
    if (Object.keys(breakdown).length) record.breakdown = breakdown;
  }
  return record;
}

export function sanitizeHistory(value: unknown): ScoreRecord[] {
  if (!Array.isArray(value)) return [];
  return value.map(sanitizeRecord).filter((record): record is ScoreRecord => Boolean(record));
}

export function loadHistory() {
  return sanitizeHistory(readJson<unknown>(HISTORY_KEY, []));
}

export function saveHistory(records: ScoreRecord[]) {
  writeJson(HISTORY_KEY, records.filter((record) => !record.id.startsWith("seed-")));
}

/** Adds imported records to the existing ones; same id = same record (never duplicated). Newest first. */
export function mergeHistory(current: ScoreRecord[], incoming: ScoreRecord[]) {
  const byId = new Map(current.map((record) => [record.id, record]));
  let added = 0;
  for (const record of incoming) {
    if (!byId.has(record.id)) {
      byId.set(record.id, record);
      added += 1;
    }
  }
  return { records: [...byId.values()].sort((a, b) => b.createdAt - a.createdAt), added };
}

export const rankRecords = (records: ScoreRecord[]) =>
  [...records].sort((a, b) => percentageFor(b.score, b.total) - percentageFor(a.score, a.total) || b.total - a.total || a.durationSeconds - b.durationSeconds || a.createdAt - b.createdAt);

export type Period = "week" | "all";
export type LeaderboardFilter = { categoryId: string; difficulty: Difficulty | "all"; period: Period };

export const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** Client-side leaderboard filters. Records without a stored difficulty only show under « Tous niveaux ». */
export function filterRecords(records: ScoreRecord[], filter: LeaderboardFilter, now = Date.now()) {
  return records.filter((record) => {
    if (filter.categoryId !== "all-filter" && record.categoryId !== filter.categoryId) return false;
    if (filter.difficulty !== "all" && record.difficulty !== filter.difficulty) return false;
    if (filter.period === "week" && now - record.createdAt > WEEK_MS) return false;
    return true;
  });
}

export const NO_CATEGORY_FILTER = "all-filter";

export type AccuracyRow = { key: string; correct: number; total: number; percent: number };

function toRows(map: Map<string, { correct: number; total: number }>): AccuracyRow[] {
  return [...map.entries()].map(([key, value]) => ({ key, ...value, percent: percentageFor(value.correct, value.total) })).sort((a, b) => b.total - a.total || a.key.localeCompare(b.key));
}

/** Accuracy per category: mixed series count per question through their breakdown. */
export function accuracyByCategory(records: ScoreRecord[]) {
  const map = new Map<string, { correct: number; total: number }>();
  const add = (key: string, correct: number, total: number) => {
    const entry = map.get(key) ?? { correct: 0, total: 0 };
    entry.correct += correct;
    entry.total += total;
    map.set(key, entry);
  };
  for (const record of records) {
    if (record.breakdown) for (const [key, value] of Object.entries(record.breakdown)) add(key, value.correct, value.total);
    else if (record.categoryId !== ALL_CATEGORIES) add(record.categoryId, record.score, record.total);
  }
  return toRows(map);
}

export function accuracyByDifficulty(records: ScoreRecord[]) {
  const map = new Map<string, { correct: number; total: number }>();
  for (const record of records) {
    const key = record.difficulty ?? "unknown";
    const entry = map.get(key) ?? { correct: 0, total: 0 };
    entry.correct += record.score;
    entry.total += record.total;
    map.set(key, entry);
  }
  return toRows(map);
}

export function averageSecondsPerQuestion(records: ScoreRecord[]) {
  const totals = records.reduce((sum, record) => ({ seconds: sum.seconds + record.durationSeconds, questions: sum.questions + record.total }), { seconds: 0, questions: 0 });
  return totals.questions ? Math.round((totals.seconds / totals.questions) * 10) / 10 : 0;
}

export function totalQuestionsAnswered(records: ScoreRecord[]) {
  return records.reduce((sum, record) => sum + record.total, 0);
}

/** Best previous result for the same category and difficulty (excluding the record itself). */
export function bestFor(records: ScoreRecord[], categoryId: string, difficulty: Difficulty | undefined, excludeId?: string) {
  const matching = records.filter((record) => record.id !== excludeId && record.categoryId === categoryId && record.difficulty === difficulty);
  return rankRecords(matching)[0];
}

/** True when this record beats every earlier record of the same category and difficulty. */
export function isPersonalBest(records: ScoreRecord[], record: ScoreRecord) {
  const previous = bestFor(records.filter((item) => item.createdAt <= record.createdAt), record.categoryId, record.difficulty, record.id);
  if (!previous) return true;
  const now = percentageFor(record.score, record.total);
  const before = percentageFor(previous.score, previous.total);
  return now > before || (now === before && record.total >= previous.total && record.durationSeconds < previous.durationSeconds);
}

/** Best per category × difficulty, for the stats table. */
export function personalBests(records: ScoreRecord[]) {
  const map = new Map<string, ScoreRecord>();
  for (const record of rankRecords(records)) {
    const key = `${record.categoryId}|${record.difficulty ?? "unknown"}`;
    if (!map.has(key)) map.set(key, record);
  }
  return [...map.values()];
}

// ---------------------------------------------------------------------------
// Export / import
// ---------------------------------------------------------------------------

export const EXPORT_APP = "f93-quiz";
export const EXPORT_VERSION = 1;

export type ExportBundle = { app: typeof EXPORT_APP; version: number; exportedAt: string; history: ScoreRecord[]; study?: Record<string, unknown> };

export function buildExport(history: ScoreRecord[], study: Record<string, unknown>, now = new Date()): ExportBundle {
  return { app: EXPORT_APP, version: EXPORT_VERSION, exportedAt: now.toISOString(), history, study };
}

/** Accepts our own export file or a bare array of records. */
export function parseImport(text: string): { history: ScoreRecord[]; study: Record<string, unknown> | null; error?: string } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { history: [], study: null, error: "Ce fichier n’est pas un JSON valide." };
  }
  if (Array.isArray(data)) return { history: sanitizeHistory(data), study: null };
  if (!data || typeof data !== "object") return { history: [], study: null, error: "Format de fichier non reconnu." };
  const bundle = data as Record<string, unknown>;
  if (bundle.app !== EXPORT_APP) return { history: [], study: null, error: "Ce fichier ne vient pas de F93 Quiz." };
  const study = bundle.study && typeof bundle.study === "object" ? (bundle.study as Record<string, unknown>) : null;
  return { history: sanitizeHistory(bundle.history), study };
}

const csvCell = (value: string | number) => {
  const text = String(value);
  // Neutralise spreadsheet formulas and quote cells that need it.
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",;\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export function historyToCsv(records: ScoreRecord[], categoryName: (id: string) => string) {
  const header = ["date", "joueur", "categorie", "niveau", "mode", "score", "total", "precision_pct", "duree_s"];
  const rows = records.map((record) => [
    new Date(record.createdAt).toISOString(),
    record.playerName,
    categoryName(record.categoryId),
    record.difficulty ?? "",
    record.mode ?? "",
    record.score,
    record.total,
    percentageFor(record.score, record.total),
    record.durationSeconds,
  ].map(csvCell).join(","));
  return [header.join(","), ...rows].join("\n");
}

export function downloadText(filename: string, text: string, type: string) {
  if (typeof document === "undefined") return;
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
