import { describe, expect, it } from "vitest";
import { earnedAchievements, newlyEarned } from "./achievements";
import { checkPlayerName, cleanPlayerName, normalizeForCheck } from "./playerName";
import { mergeBank, fallbackCategory } from "./questionBank";
import { buildErrorReport } from "./report";
import { viewForPath } from "./routes";
import { clampTextScale, DEFAULT_SETTINGS, normalizeSettings } from "./settings";
import { pickFrenchVoice, questionSpeechText } from "./speech";
import { shareText } from "./shareCard";
import type { QuizQuestion, ScoreRecord } from "@shared/quiz";

const question: QuizQuestion = { id: "q1", categoryId: "cardio", difficulty: "Easy", prompt: "Énoncé ?", options: [{ id: "a", label: "Un" }, { id: "b", label: "Deux" }], correctOption: "b", explanation: "Parce que." };

describe("player name check", () => {
  it("trims, length-checks and accepts normal names (accents, Nazir, Ramjahn…)", () => {
    expect(cleanPlayerName("  Ana   Lopez ")).toBe("Ana Lopez");
    expect(checkPlayerName("  Joueur F93 ")).toEqual({ ok: true, value: "Joueur F93" });
    expect(checkPlayerName("Hélène-Marie O'Neil").ok).toBe(true);
    expect(checkPlayerName("Nazir").ok).toBe(true);
    expect(checkPlayerName("Bitencourt").ok).toBe(true);
    expect(checkPlayerName("a").ok).toBe(false);
    expect(checkPlayerName("x".repeat(25)).ok).toBe(false);
    expect(checkPlayerName("<script>").ok).toBe(false);
    expect(checkPlayerName("___").ok).toBe(false);
  });

  it("blocks insults, also with accents or look-alike digits", () => {
    expect(checkPlayerName("Putain").ok).toBe(false);
    expect(checkPlayerName("encülé").ok).toBe(false);
    expect(checkPlayerName("FuckYou").ok).toBe(false);
    expect(checkPlayerName("c0nnard").ok).toBe(false);
    expect(normalizeForCheck("Élè5")).toBe("eles");
  });
});

describe("settings", () => {
  it("falls back to defaults field by field", () => {
    expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings({ timer: "off", questionCount: 7, sounds: true, dailyGoal: 13, textScale: 5 })).toMatchObject({ timer: "off", questionCount: 5, sounds: true, dailyGoal: 10, textScale: 1.3 });
    expect(clampTextScale(0.2)).toBe(0.9);
    expect(clampTextScale(Number.NaN)).toBe(1);
  });
});

describe("routes", () => {
  it("maps addresses to views", () => {
    expect(viewForPath("/")).toBe("setup");
    expect(viewForPath("/jouer/")).toBe("setup");
    expect(viewForPath("/classement?x=1")).toBe("leaderboard");
    expect(viewForPath("/historique")).toBe("history");
    expect(viewForPath("/reviser")).toBe("study");
    expect(viewForPath("/inconnu")).toBeNull();
  });
});

describe("question bank merge", () => {
  it("adds imported questions, keeps bank ids first and creates missing categories", () => {
    const pack = { id: "p", name: "Pack", importedAt: 0, categories: [], questions: [{ ...question, id: "q1", prompt: "autre" }, { ...question, id: "p1", categoryId: "pharma" }] };
    const merged = mergeBank([{ id: "cardio", name: "Cardio", topic: "", description: "", icon: "heart", accent: "fuchsia", questionCount: 18 }], [question], [pack]);
    expect(merged.questions.map((item) => item.id)).toEqual(["q1", "p1"]);
    expect(merged.questions[0].prompt).toBe("Énoncé ?");
    expect(merged.categories.map((category) => [category.id, category.questionCount])).toEqual([["cardio", 1], ["pharma", 1]]);
    expect(fallbackCategory("pharma").topic).toBe("Questions importées");
  });
});

describe("achievements", () => {
  const rec = (overrides: Partial<ScoreRecord>): ScoreRecord => ({ id: Math.random().toString(), playerName: "A", categoryId: "cardio", score: 5, total: 5, durationSeconds: 30, createdAt: 1, ...overrides });
  it("earns badges from local data only", () => {
    const earned = earnedAchievements([rec({}), rec({ categoryId: "all", mode: "daily", breakdown: { neuro: { correct: 1, total: 1 } } })], { "2026-12-14": 1, "2026-12-15": 1, "2026-12-16": 1 }, ["cardio", "neuro"], new Date(2026, 11, 16));
    expect([...earned].sort()).toEqual(["all-categories", "daily", "first-series", "perfect", "streak-3"]);
    expect(newlyEarned(earned, new Set(["perfect"])).map((item) => item.id)).not.toContain("perfect");
  });
});

describe("text helpers", () => {
  it("builds a readable error report", () => {
    const report = buildErrorReport(question, "  La réponse A me semble juste ", { categoryName: "Cardio", when: new Date(2026, 11, 16) });
    expect(report).toContain("Question : q1 (Cardio, Easy)");
    expect(report).toContain("Deux  ← réponse indiquée");
    expect(report).toContain("Remarque : La réponse A me semble juste");
  });

  it("reads questions aloud with letters and prefers a French voice", () => {
    expect(questionSpeechText(question)).toBe("Énoncé ? Réponse A : Un. Réponse B : Deux.");
    const voices = [{ lang: "en-US" }, { lang: "fr-FR" }, { lang: "fr-CA" }] as SpeechSynthesisVoice[];
    expect(pickFrenchVoice(voices)?.lang).toBe("fr-CA");
    expect(pickFrenchVoice([{ lang: "en-GB" }] as SpeechSynthesisVoice[])).toBeNull();
  });

  it("writes the share text", () => {
    expect(shareText({ score: 4, total: 5, percentage: 80, gradeLabel: "Distinction", categoryName: "Cardio", difficulty: "Easy", duration: "01:00", dateLabel: "" })).toBe("J’ai obtenu 4/5 (80 %) en Cardio · Easy sur F93 Quiz.");
  });
});
