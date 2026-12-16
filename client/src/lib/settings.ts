import { readJson, writeJson } from "./storage";

export const SETTINGS_KEY = "f93-quiz-settings";
export const TEXT_SCALE_KEY = "f93-quiz-text-scale";

export type QuestionCountSetting = 5 | 10 | "all";
export type TimerSetting = 15 | 30 | 60 | "off";

export type QuizSettings = {
  questionCount: QuestionCountSetting;
  timer: TimerSetting;
  shuffle: boolean;
  askConfidence: boolean;
  sounds: boolean;
  haptics: boolean;
  dailyGoal: number;
  textScale: number;
};

export const DEFAULT_SETTINGS: QuizSettings = {
  questionCount: 5,
  timer: 30,
  shuffle: true,
  askConfidence: false,
  sounds: false,
  haptics: true,
  dailyGoal: 10,
  textScale: 1,
};

export const TEXT_SCALE_MIN = 0.9;
export const TEXT_SCALE_MAX = 1.3;
export const TEXT_SCALE_STEP = 0.1;
export const DAILY_GOAL_OPTIONS = [5, 10, 20, 30];

const roundScale = (value: number) => Math.round(value * 100) / 100;

export function clampTextScale(value: number) {
  if (!Number.isFinite(value)) return 1;
  return roundScale(Math.min(TEXT_SCALE_MAX, Math.max(TEXT_SCALE_MIN, value)));
}

/** Reads settings field by field: anything missing or invalid falls back to its default. */
export function normalizeSettings(raw: unknown): QuizSettings {
  const value = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const questionCount = value.questionCount === 5 || value.questionCount === 10 || value.questionCount === "all" ? value.questionCount : DEFAULT_SETTINGS.questionCount;
  const timer = value.timer === 15 || value.timer === 30 || value.timer === 60 || value.timer === "off" ? value.timer : DEFAULT_SETTINGS.timer;
  const bool = (key: keyof QuizSettings) => (typeof value[key] === "boolean" ? (value[key] as boolean) : (DEFAULT_SETTINGS[key] as boolean));
  const dailyGoal = typeof value.dailyGoal === "number" && DAILY_GOAL_OPTIONS.includes(value.dailyGoal) ? value.dailyGoal : DEFAULT_SETTINGS.dailyGoal;
  const textScale = typeof value.textScale === "number" ? clampTextScale(value.textScale) : DEFAULT_SETTINGS.textScale;
  return { questionCount, timer, shuffle: bool("shuffle"), askConfidence: bool("askConfidence"), sounds: bool("sounds"), haptics: bool("haptics"), dailyGoal, textScale };
}

export function loadSettings() {
  return normalizeSettings(readJson<unknown>(SETTINGS_KEY, {}));
}

export function saveSettings(settings: QuizSettings) {
  writeJson(SETTINGS_KEY, settings);
  writeJson(TEXT_SCALE_KEY, settings.textScale);
}

export function applyTextScale(scale: number) {
  if (typeof document === "undefined") return;
  document.documentElement.style.setProperty("--text-scale", String(clampTextScale(scale)));
}

export function timerSeconds(timer: TimerSetting) {
  return timer === "off" ? null : timer;
}
