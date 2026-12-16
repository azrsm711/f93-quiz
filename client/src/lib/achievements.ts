import { ALL_CATEGORIES, percentageFor, type ScoreRecord } from "@shared/quiz";
import { currentStreak, longestStreak, type ActivityLog } from "./localStudy";
import { readJson, writeJson } from "./storage";

export type Achievement = { id: string; title: string; description: string; emoji: string };

export const ACHIEVEMENTS: Achievement[] = [
  { id: "first-series", title: "Premier pas", description: "Terminer une première série.", emoji: "🎯" },
  { id: "perfect", title: "Sans faute", description: "Obtenir 100 % sur une série d’au moins 5 questions.", emoji: "💯" },
  { id: "streak-3", title: "Régularité", description: "Réviser 3 jours de suite.", emoji: "🔥" },
  { id: "streak-5", title: "Cinq jours", description: "Réviser 5 jours de suite.", emoji: "📅" },
  { id: "all-categories", title: "Tour complet", description: "Jouer chaque catégorie au moins une fois.", emoji: "🧭" },
  { id: "fifty-questions", title: "Cinquante réponses", description: "Répondre à 50 questions au total.", emoji: "🧠" },
  { id: "daily", title: "Défi relevé", description: "Terminer un « Défi du jour ».", emoji: "☀️" },
  { id: "exam", title: "Examen blanc", description: "Terminer un examen blanc.", emoji: "📝" },
  { id: "ten-series", title: "Habitude", description: "Terminer 10 séries.", emoji: "🏅" },
];

export const ACHIEVEMENTS_KEY = "f93-quiz-achievements";

/** Which badges the local data earns. Computed from history and activity, so it can never drift. */
export function earnedAchievements(history: ScoreRecord[], activity: ActivityLog, categoryIds: string[], today = new Date()) {
  const earned = new Set<string>();
  if (history.length >= 1) earned.add("first-series");
  if (history.length >= 10) earned.add("ten-series");
  if (history.some((record) => record.total >= 5 && percentageFor(record.score, record.total) === 100)) earned.add("perfect");
  const streak = Math.max(currentStreak(activity, today), longestStreak(activity));
  if (streak >= 3) earned.add("streak-3");
  if (streak >= 5) earned.add("streak-5");
  const played = new Set<string>();
  for (const record of history) {
    if (record.breakdown) Object.keys(record.breakdown).forEach((id) => played.add(id));
    else if (record.categoryId !== ALL_CATEGORIES) played.add(record.categoryId);
  }
  if (categoryIds.length > 0 && categoryIds.every((id) => played.has(id))) earned.add("all-categories");
  if (history.reduce((sum, record) => sum + record.total, 0) >= 50) earned.add("fifty-questions");
  if (history.some((record) => record.mode === "daily")) earned.add("daily");
  if (history.some((record) => record.mode === "exam")) earned.add("exam");
  return earned;
}

/** Badges already shown to the player (so a new one gets one toast, once). */
export function loadSeenAchievements() {
  const value = readJson<unknown>(ACHIEVEMENTS_KEY, []);
  return new Set(Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []);
}

export function saveSeenAchievements(ids: Iterable<string>) {
  writeJson(ACHIEVEMENTS_KEY, [...ids]);
}

export function newlyEarned(earned: Set<string>, seen: Set<string>) {
  return ACHIEVEMENTS.filter((achievement) => earned.has(achievement.id) && !seen.has(achievement.id));
}
