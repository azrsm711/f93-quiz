import { localDateKey, type Confidence } from "@shared/quiz";
import { readJson, removeKey, writeJson } from "./storage";

export const STUDY_KEYS = {
  mistakes: "f93-quiz-mistakes",
  bookmarks: "f93-quiz-bookmarks",
  leitner: "f93-quiz-leitner",
  activity: "f93-quiz-activity",
  confidence: "f93-quiz-confidence",
  achievements: "f93-quiz-achievements",
} as const;

const DAY_MS = 24 * 60 * 60 * 1000;

// ---------------------------------------------------------------------------
// Mistake bank
// ---------------------------------------------------------------------------

export type MistakeEntry = { misses: number; lastMissedAt: number; correctStreak: number };
export type MistakeBank = Record<string, MistakeEntry>;

/** A mistake stays in the bank until it is answered right twice in a row. */
export const MISTAKE_CLEAR_STREAK = 2;

export function recordMistakeResult(bank: MistakeBank, questionId: string, correct: boolean, now = Date.now()): MistakeBank {
  const entry = bank[questionId];
  if (!correct) return { ...bank, [questionId]: { misses: (entry?.misses ?? 0) + 1, lastMissedAt: now, correctStreak: 0 } };
  if (!entry) return bank;
  const correctStreak = entry.correctStreak + 1;
  if (correctStreak >= MISTAKE_CLEAR_STREAK) {
    const { [questionId]: _cleared, ...rest } = bank;
    return rest;
  }
  return { ...bank, [questionId]: { ...entry, correctStreak } };
}

/** Most-missed and most recent first. */
export function mistakeIds(bank: MistakeBank) {
  return Object.entries(bank).sort(([, a], [, b]) => b.misses - a.misses || b.lastMissedAt - a.lastMissedAt).map(([id]) => id);
}

// ---------------------------------------------------------------------------
// Spaced repetition (Leitner boxes)
// ---------------------------------------------------------------------------

export type LeitnerCard = { box: number; dueAt: number; lastSeenAt: number };
export type LeitnerDeck = Record<string, LeitnerCard>;

/** Days before a card in box 1…5 comes back. A right answer in box 5 retires the card. */
export const LEITNER_INTERVAL_DAYS = [0, 1, 3, 7, 14];
export const LEITNER_BOXES = LEITNER_INTERVAL_DAYS.length;

export function leitnerReview(deck: LeitnerDeck, questionId: string, correct: boolean, now = Date.now()): LeitnerDeck {
  const card = deck[questionId];
  if (!correct) return { ...deck, [questionId]: { box: 1, dueAt: now, lastSeenAt: now } };
  if (!card) return deck;
  const box = card.box + 1;
  if (box > LEITNER_BOXES) {
    const { [questionId]: _retired, ...rest } = deck;
    return rest;
  }
  return { ...deck, [questionId]: { box, dueAt: now + LEITNER_INTERVAL_DAYS[box - 1] * DAY_MS, lastSeenAt: now } };
}

export function dueCards(deck: LeitnerDeck, now = Date.now()) {
  return Object.entries(deck).filter(([, card]) => card.dueAt <= now).sort(([, a], [, b]) => a.box - b.box || a.dueAt - b.dueAt).map(([id]) => id);
}

export function boxCounts(deck: LeitnerDeck) {
  const counts = Array.from({ length: LEITNER_BOXES }, () => 0);
  for (const card of Object.values(deck)) counts[Math.min(LEITNER_BOXES, Math.max(1, card.box)) - 1] += 1;
  return counts;
}

// ---------------------------------------------------------------------------
// Daily activity, streak and goal
// ---------------------------------------------------------------------------

export type ActivityLog = Record<string, number>;

export function addActivity(log: ActivityLog, answered: number, date = new Date()): ActivityLog {
  if (answered <= 0) return log;
  const key = localDateKey(date);
  return { ...log, [key]: (log[key] ?? 0) + answered };
}

/** Consecutive days with practice, ending today (or yesterday, so the streak survives until tonight). */
export function currentStreak(log: ActivityLog, today = new Date()) {
  const cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (!(log[localDateKey(cursor)] > 0)) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (log[localDateKey(cursor)] > 0) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function longestStreak(log: ActivityLog) {
  const days = Object.keys(log).filter((key) => log[key] > 0).sort();
  let best = 0;
  let run = 0;
  let previous: Date | null = null;
  for (const key of days) {
    const [year, month, day] = key.split("-").map(Number);
    const date = new Date(year, month - 1, day);
    if (previous) {
      const next = new Date(previous);
      next.setDate(next.getDate() + 1);
      run = localDateKey(next) === key ? run + 1 : 1;
    } else run = 1;
    best = Math.max(best, run);
    previous = date;
  }
  return best;
}

export function todayCount(log: ActivityLog, today = new Date()) {
  return log[localDateKey(today)] ?? 0;
}

// ---------------------------------------------------------------------------
// Confidence calibration
// ---------------------------------------------------------------------------

export type ConfidenceLog = Record<Confidence, { correct: number; total: number }>;
export const EMPTY_CONFIDENCE: ConfidenceLog = { sure: { correct: 0, total: 0 }, unsure: { correct: 0, total: 0 }, guess: { correct: 0, total: 0 } };
export const CONFIDENCE_LABELS: Record<Confidence, string> = { sure: "Sûr", unsure: "Hésitant", guess: "Deviné" };

export function addConfidence(log: ConfidenceLog, confidence: Confidence, correct: boolean): ConfidenceLog {
  const entry = log[confidence] ?? { correct: 0, total: 0 };
  return { ...log, [confidence]: { correct: entry.correct + (correct ? 1 : 0), total: entry.total + 1 } };
}

// ---------------------------------------------------------------------------
// Validation and storage
// ---------------------------------------------------------------------------

const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === "object" && !Array.isArray(value);
const isNum = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

export function sanitizeMistakes(value: unknown): MistakeBank {
  if (!isRecord(value)) return {};
  const bank: MistakeBank = {};
  for (const [id, entry] of Object.entries(value)) {
    if (isRecord(entry) && isNum(entry.misses) && entry.misses > 0) bank[id] = { misses: entry.misses, lastMissedAt: isNum(entry.lastMissedAt) ? entry.lastMissedAt : 0, correctStreak: isNum(entry.correctStreak) ? entry.correctStreak : 0 };
  }
  return bank;
}

export function sanitizeBookmarks(value: unknown): string[] {
  return Array.isArray(value) ? [...new Set(value.filter((item): item is string => typeof item === "string" && item.length > 0 && item.length <= 80))] : [];
}

export function sanitizeLeitner(value: unknown): LeitnerDeck {
  if (!isRecord(value)) return {};
  const deck: LeitnerDeck = {};
  for (const [id, card] of Object.entries(value)) {
    if (isRecord(card) && isNum(card.box) && isNum(card.dueAt)) deck[id] = { box: Math.min(LEITNER_BOXES, Math.max(1, Math.round(card.box))), dueAt: card.dueAt, lastSeenAt: isNum(card.lastSeenAt) ? card.lastSeenAt : 0 };
  }
  return deck;
}

export function sanitizeActivity(value: unknown): ActivityLog {
  if (!isRecord(value)) return {};
  const log: ActivityLog = {};
  for (const [key, count] of Object.entries(value)) if (/^\d{4}-\d{2}-\d{2}$/.test(key) && isNum(count) && count > 0) log[key] = Math.round(count);
  return log;
}

export function sanitizeConfidence(value: unknown): ConfidenceLog {
  const log: ConfidenceLog = { sure: { ...EMPTY_CONFIDENCE.sure }, unsure: { ...EMPTY_CONFIDENCE.unsure }, guess: { ...EMPTY_CONFIDENCE.guess } };
  if (!isRecord(value)) return log;
  for (const key of Object.keys(log) as Confidence[]) {
    const entry = value[key];
    if (isRecord(entry) && isNum(entry.correct) && isNum(entry.total) && entry.total >= entry.correct && entry.correct >= 0) log[key] = { correct: entry.correct, total: entry.total };
  }
  return log;
}

export type StudyState = {
  mistakes: MistakeBank;
  bookmarks: string[];
  leitner: LeitnerDeck;
  activity: ActivityLog;
  confidence: ConfidenceLog;
};

export function sanitizeStudy(value: unknown): StudyState {
  const raw = isRecord(value) ? value : {};
  return {
    mistakes: sanitizeMistakes(raw.mistakes),
    bookmarks: sanitizeBookmarks(raw.bookmarks),
    leitner: sanitizeLeitner(raw.leitner),
    activity: sanitizeActivity(raw.activity),
    confidence: sanitizeConfidence(raw.confidence),
  };
}

export function loadStudy(): StudyState {
  return {
    mistakes: sanitizeMistakes(readJson<unknown>(STUDY_KEYS.mistakes, {})),
    bookmarks: sanitizeBookmarks(readJson<unknown>(STUDY_KEYS.bookmarks, [])),
    leitner: sanitizeLeitner(readJson<unknown>(STUDY_KEYS.leitner, {})),
    activity: sanitizeActivity(readJson<unknown>(STUDY_KEYS.activity, {})),
    confidence: sanitizeConfidence(readJson<unknown>(STUDY_KEYS.confidence, {})),
  };
}

export function saveStudy(state: StudyState) {
  writeJson(STUDY_KEYS.mistakes, state.mistakes);
  writeJson(STUDY_KEYS.bookmarks, state.bookmarks);
  writeJson(STUDY_KEYS.leitner, state.leitner);
  writeJson(STUDY_KEYS.activity, state.activity);
  writeJson(STUDY_KEYS.confidence, state.confidence);
}

export function clearStudy() {
  Object.values(STUDY_KEYS).forEach(removeKey);
}

/** Imported study data is merged: more misses / more activity win, bookmarks are united. */
export function mergeStudy(current: StudyState, incoming: StudyState): StudyState {
  const mistakes = { ...current.mistakes };
  for (const [id, entry] of Object.entries(incoming.mistakes)) if (!mistakes[id] || entry.misses > mistakes[id].misses) mistakes[id] = entry;
  const leitner = { ...current.leitner };
  for (const [id, card] of Object.entries(incoming.leitner)) if (!leitner[id] || card.lastSeenAt > leitner[id].lastSeenAt) leitner[id] = card;
  const activity = { ...current.activity };
  for (const [key, count] of Object.entries(incoming.activity)) activity[key] = Math.max(activity[key] ?? 0, count);
  const confidence = { ...current.confidence };
  for (const key of Object.keys(confidence) as Confidence[]) if (incoming.confidence[key].total > confidence[key].total) confidence[key] = incoming.confidence[key];
  return { mistakes, bookmarks: [...new Set([...current.bookmarks, ...incoming.bookmarks])], leitner, activity, confidence };
}

/** Applies one answered question to every local study tool. */
export function applyAnswer(state: StudyState, input: { questionId: string; correct: boolean; confidence?: Confidence; fromLeitner?: boolean }, now = Date.now()): StudyState {
  const inDeck = Boolean(state.leitner[input.questionId]);
  return {
    ...state,
    mistakes: recordMistakeResult(state.mistakes, input.questionId, input.correct, now),
    // Missed questions enter the spaced-repetition deck; cards only move up when reviewed while due (or in a Leitner series).
    leitner: !input.correct || (inDeck && (input.fromLeitner || state.leitner[input.questionId].dueAt <= now)) ? leitnerReview(state.leitner, input.questionId, input.correct, now) : state.leitner,
    confidence: input.confidence ? addConfidence(state.confidence, input.confidence, input.correct) : state.confidence,
    activity: addActivity(state.activity, 1, new Date(now)),
  };
}
